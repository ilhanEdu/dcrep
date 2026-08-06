/**
 * AI-judge service (Phase 2, week 1 — SHADOW MODE).
 *
 * messageCreate enqueues eligible messages; a small in-process worker judges
 * them asynchronously against the server's brain and stores the verdict in
 * ai_scores. In shadow mode nothing feeds back into contribution quality or
 * ranks — the stored scores exist so heuristic-vs-AI can be compared before
 * the blend is flipped on (week 3, after the eval gate).
 *
 * Safety posture: the judge is strictly additive. Disabled without
 * AI_JUDGE_ENABLED + ANTHROPIC_API_KEY; every failure path drops the job and
 * logs — a judge outage can never affect message handling.
 */

import { PLAN_LIMITS } from '@dcrep/shared';
import {
  applyAiQuality,
  db,
  getCachedAiScore,
  getEffectivePlan,
  getServerBrain,
  monthlyAiJudgmentCount,
  platformMonthlyAiJudgmentCount,
  saveAiScore,
  type BrainExample,
  type ServerBrain,
} from '@dcrep/db';
import { queueRecompute } from './score-service.js';
import {
  isProviderId,
  judgeMessage,
  resolveCaller,
  resolveJudgeModel,
  type BrainExampleInput,
  type BrainInput,
  type JudgeProviderConfig,
} from '@dcrep/ai-judge';
import { decryptCredential } from '@dcrep/shared/credentials';

export interface JudgeJob {
  serverId: string;
  contentHash: string;
  content: string;
  channelType: string;
  isThreadReply: boolean;
  heuristicScore: number;
}

const MAX_PENDING = 200;
/** Heuristic floor: below this the cheap filter already said "not worth it". */
const MIN_HEURISTIC = Number(process.env.AI_JUDGE_MIN_HEURISTIC) || 25;
/** Per-server monthly API-judgment cap (plan tiers come later). */
const MONTHLY_BUDGET = Number(process.env.AI_JUDGE_MONTHLY_BUDGET) || 10_000;
/**
 * Platform-wide monthly ceiling on judgments billed to the OPERATOR's key.
 *
 * The per-server cap alone does not bound spend: it multiplies by server count,
 * so 100 servers on the default cap authorizes a million calls a month against
 * one API key. This is the number that actually protects the bank account, and
 * it is enforced regardless of how many servers exist.
 */
const PLATFORM_MONTHLY_BUDGET =
  Number(process.env.AI_JUDGE_PLATFORM_MONTHLY_BUDGET) || 50_000;
/** Re-check a server's budget only every N enqueues (cheap approximation). */
const BUDGET_CHECK_EVERY = 25;

const queue: JudgeJob[] = [];
let dropped = 0;
const budgetCounters = new Map<string, { count: number; sinceCheck: number; exhausted: boolean }>();

export function aiJudgeEnabled(): boolean {
  const flag = (process.env.AI_JUDGE_ENABLED ?? '').trim().toLowerCase();
  // BYOK servers work without a platform key, so the flag alone gates the
  // feature; platform-provider servers additionally need ANTHROPIC_API_KEY
  // (checked at resolution time).
  return flag === 'on' || flag === '1' || flag === 'true' || flag === 'yes';
}

/**
 * Resolve which provider judges for this server: the admin's own key (BYOK,
 * any provider in the registry) or the platform default. Null = can't judge
 * (no usable key) — the job is skipped silently.
 */
function resolveProviderConfig(
  brain: ServerBrain,
): { config: JudgeProviderConfig; byok: boolean } | null {
  if (brain.aiProvider !== 'platform' && isProviderId(brain.aiProvider) && brain.aiModel) {
    const apiKey = brain.aiApiKeyEnc ? decryptCredential(brain.aiApiKeyEnc) : null;
    if (apiKey) {
      return {
        config: {
          provider: brain.aiProvider,
          model: brain.aiModel,
          apiKey,
          baseUrl: brain.aiBaseUrl ?? undefined,
        },
        byok: true,
      };
    }
    console.warn(
      `[ai-judge] server ${brain.serverId} has BYOK config but the key can't be decrypted — falling back to platform`,
    );
  }
  const platformKey = process.env.ANTHROPIC_API_KEY;
  if (!platformKey) return null;
  return {
    config: { provider: 'anthropic', model: resolveJudgeModel(), apiKey: platformKey },
    byok: false,
  };
}

/** Cheap synchronous eligibility check — called on the hot path. */
export function shouldJudge(heuristicScore: number, contentLength: number): boolean {
  if (!aiJudgeEnabled()) return false;
  if (heuristicScore < MIN_HEURISTIC) return false;
  if (contentLength < 20) return false;
  return true;
}

/** Enqueue a message for async judgment. Never throws; drops when saturated. */
export function enqueueJudgment(job: JudgeJob): void {
  if (queue.length >= MAX_PENDING) {
    dropped++;
    if (dropped % 100 === 1) console.warn(`[ai-judge] queue full — dropped ${dropped} so far`);
    return;
  }
  queue.push(job);
  schedulePump();
}

/**
 * The in-flight drain, or null when idle. Doubles as the re-entrancy guard and
 * as the handle `drainJudgeQueue` awaits.
 */
let pumping: Promise<void> | null = null;

/**
 * Judgments in flight at once.
 *
 * The drain was strictly serial, so throughput was one provider round trip at a
 * time — a few hundred milliseconds each, which is a ceiling well under one
 * message per second. Any community busy enough to want an AI judge overruns
 * that immediately and the queue simply sheds at MAX_PENDING, meaning the
 * feature quietly did nothing precisely where it was needed.
 *
 * Kept modest deliberately: every one of these is a paid provider call against
 * a shared rate limit, and the budget gates below are per-call rather than
 * per-second. Raise it only alongside the spend you expect.
 */
const JUDGE_CONCURRENCY = Math.max(1, Number(process.env.AI_JUDGE_CONCURRENCY) || 4);

/** One worker, pulling from the shared queue until it is empty. */
async function judgeWorker(): Promise<void> {
  while (queue.length > 0) {
    const job = queue.shift()!;
    try {
      await processJob(job);
    } catch (err) {
      console.error(`[ai-judge] judgment failed for ${job.contentHash.slice(0, 8)}:`, err);
    }
  }
}

async function pump(): Promise<void> {
  await Promise.all(Array.from({ length: JUDGE_CONCURRENCY }, () => judgeWorker()));
}

function schedulePump(): void {
  if (pumping) return;
  pumping = pump().finally(() => {
    pumping = null;
    // A job enqueued between the loop exiting and this callback running would
    // otherwise sit in the queue with nothing scheduled to drain it.
    if (queue.length > 0) schedulePump();
  });
}

/**
 * Wait for queued judgments to finish (graceful shutdown).
 *
 * Shutdown drained the score queue but not this one, so every deploy discarded
 * whatever was still pending here. That is survivable while the judge runs in
 * shadow mode; once the blend is live a dropped judgment is a contribution
 * permanently scored on the heuristic alone.
 */
export function drainJudgeQueue(): Promise<void> {
  return pumping ?? Promise.resolve();
}

async function processJob(job: JudgeJob): Promise<void> {
  const { brain, examples } = await getServerBrain(db, job.serverId);

  const resolved = resolveProviderConfig(brain);
  if (!resolved) return; // no usable key anywhere — judge silently sits out
  const { config, byok } = resolved;

  // Plan gate (crypto billing): platform-key judging is a paid feature;
  // BYOK judging stays free on every plan — the admin pays their own provider.
  if (!byok && process.env.BILLING_ENABLED === 'true') {
    const plan = await getEffectivePlan(db, job.serverId);
    if (!PLAN_LIMITS[plan]?.aiJudgePlatform) return;
  }

  // Cache: same message + same brain version + same model → free, no API call.
  const cached = await getCachedAiScore(
    db,
    job.serverId,
    job.contentHash,
    brain.version,
    config.model,
  );
  if (cached) {
    // Repost of an already-judged message: still blend it into the fresh
    // contribution row when the blend is live.
    if (brain.blendEnabled) await blendIn(job, cached.score);
    return;
  }

  // Budgets protect the OPERATOR's key. BYOK servers spend their own money on
  // their own rate limits, so neither cap applies to them.
  if (!byok) {
    if (await platformBudgetExhausted()) return;
    if (await budgetExhausted(job.serverId)) return;
  }

  const caller = resolveCaller(config);
  const verdict = await judgeMessage(caller, toBrainInput(brain), toExampleInputs(examples), {
    content: job.content,
    channelType: job.channelType,
    isThreadReply: job.isThreadReply,
    heuristicScore: job.heuristicScore,
  });
  if (!verdict) {
    console.warn(`[ai-judge] unparseable verdict for ${job.contentHash.slice(0, 8)} — skipped`);
    return;
  }

  await saveAiScore(db, {
    serverId: job.serverId,
    contentHash: job.contentHash,
    brainVersion: brain.version,
    score: verdict.score,
    reason: verdict.reason,
    model: config.model,
  });
  if (!byok) bumpBudget(job.serverId);

  // §9 blend flip — once the server passes its eval gate, AI verdicts feed
  // contribution quality (30% heuristic / 70% AI) and ranks recompute.
  if (brain.blendEnabled) await blendIn(job, verdict.score);
}

async function blendIn(job: JudgeJob, aiScore: number): Promise<void> {
  const blended = Math.round(
    Math.min(100, Math.max(0, job.heuristicScore * 0.3 + aiScore * 0.7)),
  );
  const affected = await applyAiQuality(db, job.serverId, job.contentHash, blended);
  for (const serverMemberId of affected) queueRecompute(serverMemberId);
}

/**
 * Platform-wide budget gate. Checked before the per-server one so a single
 * server can never spend the whole platform allowance, and re-synced from the
 * DB on the same cadence so a restart can't reset it to zero.
 */
let platformBudget: { count: number; sinceCheck: number; monthKey: string } | null = null;

async function platformBudgetExhausted(): Promise<boolean> {
  const monthKey = new Date().toISOString().slice(0, 7);
  if (
    !platformBudget ||
    platformBudget.monthKey !== monthKey ||
    platformBudget.sinceCheck >= BUDGET_CHECK_EVERY
  ) {
    const used = await platformMonthlyAiJudgmentCount(db);
    platformBudget = { count: used, sinceCheck: 0, monthKey };
  }
  platformBudget.sinceCheck++;

  if (platformBudget.count >= PLATFORM_MONTHLY_BUDGET) {
    if (platformBudget.count % 100 === 0) {
      console.error(
        `[ai-judge] PLATFORM budget exhausted (${platformBudget.count}/${PLATFORM_MONTHLY_BUDGET}) — platform-key judging paused until next month`,
      );
    }
    platformBudget.count++; // keep the modulo from spamming every call
    return true;
  }
  return false;
}

/** Budget gate with an in-memory counter refreshed from the DB periodically. */
async function budgetExhausted(serverId: string): Promise<boolean> {
  const monthKey = new Date().toISOString().slice(0, 7);
  const key = `${serverId}:${monthKey}`;
  let entry = budgetCounters.get(key);
  if (!entry || entry.sinceCheck >= BUDGET_CHECK_EVERY) {
    // (Re)sync from DB — authoritative across restarts and multiple months.
    const used = await monthlyAiJudgmentCount(db, serverId);
    entry = { count: used, sinceCheck: 0, exhausted: used >= MONTHLY_BUDGET };
    // New month → old keys become garbage; sweep occasionally.
    if (budgetCounters.size > 5_000) budgetCounters.clear();
    budgetCounters.set(key, entry);
    if (entry.exhausted) {
      console.warn(`[ai-judge] server ${serverId} exhausted monthly budget (${used}/${MONTHLY_BUDGET})`);
    }
  }
  entry.sinceCheck++;
  return entry.exhausted;
}

function bumpBudget(serverId: string): void {
  const key = `${serverId}:${new Date().toISOString().slice(0, 7)}`;
  const entry = budgetCounters.get(key);
  if (entry) {
    entry.count++;
    entry.exhausted = entry.count >= MONTHLY_BUDGET;
  }
  if (platformBudget) platformBudget.count++;
}

function toBrainInput(brain: ServerBrain): BrainInput {
  return {
    about: brain.about,
    values: Array.isArray(brain.values) ? (brain.values as string[]) : [],
    neverRewarded: brain.neverRewarded,
    knowledge: brain.knowledge,
  };
}

function toExampleInputs(examples: BrainExample[]): BrainExampleInput[] {
  return examples.map((e) => ({
    contentExcerpt: e.contentExcerpt,
    verdict: e.verdict,
    adminNote: e.adminNote,
  }));
}

/** Queue depth for the heartbeat log. */
export function aiJudgeQueueDepth(): number {
  return queue.length;
}
