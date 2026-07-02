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

import {
  db,
  getCachedAiScore,
  getServerBrain,
  monthlyAiJudgmentCount,
  saveAiScore,
  type BrainExample,
  type ServerBrain,
} from '@dcrep/db';
import {
  createAnthropicCaller,
  judgeMessage,
  resolveJudgeModel,
  type BrainExampleInput,
  type BrainInput,
  type ModelCaller,
} from '@dcrep/ai-judge';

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
/** Re-check a server's budget only every N enqueues (cheap approximation). */
const BUDGET_CHECK_EVERY = 25;

const queue: JudgeJob[] = [];
let running = false;
let caller: ModelCaller | null = null;
let dropped = 0;
const budgetCounters = new Map<string, { count: number; sinceCheck: number; exhausted: boolean }>();

export function aiJudgeEnabled(): boolean {
  const flag = (process.env.AI_JUDGE_ENABLED ?? '').trim().toLowerCase();
  const on = flag === 'on' || flag === '1' || flag === 'true' || flag === 'yes';
  return on && Boolean(process.env.ANTHROPIC_API_KEY);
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
  void pump();
}

async function pump(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length > 0) {
      const job = queue.shift()!;
      try {
        await processJob(job);
      } catch (err) {
        console.error(`[ai-judge] judgment failed for ${job.contentHash.slice(0, 8)}:`, err);
      }
    }
  } finally {
    running = false;
  }
}

async function processJob(job: JudgeJob): Promise<void> {
  const { brain, examples } = await getServerBrain(db, job.serverId);

  // Cache: same message + same brain version → free, no API call.
  const cached = await getCachedAiScore(db, job.serverId, job.contentHash, brain.version);
  if (cached) return;

  if (await budgetExhausted(job.serverId)) return;

  caller ??= createAnthropicCaller();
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
    model: resolveJudgeModel(),
  });
  bumpBudget(job.serverId);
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
