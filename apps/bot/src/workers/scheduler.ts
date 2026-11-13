/**
 * Scheduler (§4.13) with a persisted job clock.
 *
 * Interval jobs (daily decay/cleanup/billing, weekly digest, ~monthly
 * archetypes) record their last run in the `job_runs` table. Every check tick
 * (15 min) we run whatever is due — so a restart or deploy never resets the
 * clock, and a job that was missed while the process was down runs shortly
 * after boot instead of silently waiting a full interval.
 *
 * A separate fast tick (60s) handles the setup welcome poll, backfill, and
 * blocklist enforcement, which need to feel responsive and are cheap no-ops
 * when there's nothing pending.
 */

import type { Client } from 'discord.js';
import { ALERT_COLORS, createLogger, sendAdminAlert } from '@dcrep/shared';
import { db, getJobLastRuns, markJobRun, recomputeQueueDepth } from '@dcrep/db';
import { runDecay } from './decay-worker.js';
import { runReactionRingSweep } from './anti-gaming-worker.js';
import { runArchetypes } from './archetype-worker.js';
import { runCleanup } from './cleanup-worker.js';
import { runBackfillPoll, runWeeklyDigest, runWelcomePoll } from './digest-worker.js';
import {
  enforceBlocks,
  runExpiryDowngrade,
  runMemberCapNotices,
  runPaymentReconciliation,
} from './billing-worker.js';
import { flushDailySummaries } from '../utils/dm-notifier.js';
import { aiJudgeEnabled, aiJudgeQueueDepth } from '../services/ai-judge-service.js';

const log = createLogger('scheduler');

const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;
const CHECK_TICK_MS = 15 * 60_000;
const WELCOME_POLL_MS = 60_000;
const HEARTBEAT_MS = 15 * 60_000;

interface Job {
  name: string;
  intervalMs: number;
  run: (client: Client) => Promise<unknown>;
}

const JOBS: Job[] = [
  { name: 'decay', intervalMs: DAY_MS, run: () => runDecay() },
  // Inside the 72h trading window, so a forming ring is seen repeatedly rather
  // than after it has already collected a cycle's rewards.
  { name: 'reaction-rings', intervalMs: 6 * HOUR_MS, run: () => runReactionRingSweep() },
  { name: 'cleanup', intervalMs: DAY_MS, run: () => runCleanup() },
  { name: 'plan-expiry', intervalMs: DAY_MS, run: () => runExpiryDowngrade() },
  { name: 'payment-reconciliation', intervalMs: DAY_MS, run: () => runPaymentReconciliation() },
  { name: 'dm-summary', intervalMs: DAY_MS, run: (c) => flushDailySummaries(c) },
  { name: 'weekly-digest', intervalMs: 7 * DAY_MS, run: (c) => runWeeklyDigest(c) },
  { name: 'member-cap-notice', intervalMs: 7 * DAY_MS, run: (c) => runMemberCapNotices(c) },
  { name: 'archetypes', intervalMs: 30 * DAY_MS, run: () => runArchetypes() },
];

let checkTimer: NodeJS.Timeout | null = null;
let welcomeTimer: NodeJS.Timeout | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;
let checking = false;

/**
 * Injected rather than imported: `index.ts` owns the limiter and already
 * imports this module, so importing it back would be a cycle.
 */
let ingestLimiter: { stats(): { inFlight: number; queued: number; shed: number } } | null = null;
let lastShedSeen = 0;

/** Run every due job, then persist the attempt time (so a failing job retries
 * next interval, not every 15 minutes, and can't tight-loop). */
async function checkDueJobs(client: Client): Promise<void> {
  if (checking) return; // don't overlap if a long job outlives the tick
  checking = true;
  try {
    const lastRuns = await getJobLastRuns(db);
    const now = Date.now();
    for (const job of JOBS) {
      const last = lastRuns.get(job.name)?.getTime() ?? 0;
      if (now - last < job.intervalMs) continue;
      await safe(job.name, () => job.run(client));
      await markJobRun(db, job.name).catch((err) =>
        console.error(`[scheduler] failed to persist run of ${job.name}:`, err),
      );
    }
  } catch (err) {
    console.error('[scheduler] job check failed:', err);
  } finally {
    checking = false;
  }
}

async function safe(label: string, fn: () => Promise<unknown>): Promise<void> {
  const startedAt = Date.now();
  try {
    const result = await fn();
    log.info('worker completed', { worker: label, durationMs: Date.now() - startedAt, result });
  } catch (err) {
    log.error('worker failed', { worker: label, durationMs: Date.now() - startedAt, err });
    // A worker that silently stops is indistinguishable from one with nothing
    // to do, so failures escalate rather than sitting in stdout.
    if (shouldAlert(`worker:${label}`)) {
      await sendAdminAlert({
        title: `⚠️ Worker failed: ${label}`,
        description: err instanceof Error ? err.message.slice(0, 500) : String(err).slice(0, 500),
        color: ALERT_COLORS.warn,
      });
    }
  }
}

export function startScheduler(
  client: Client,
  limiter?: { stats(): { inFlight: number; queued: number; shed: number } },
): void {
  ingestLimiter = limiter ?? null;
  // Catch up on anything missed while the process was down, shortly after boot.
  setTimeout(() => {
    void checkDueJobs(client);
    void safe('blocklist', () => enforceBlocks(client));
  }, 10_000);
  checkTimer = setInterval(() => void checkDueJobs(client), CHECK_TICK_MS);
  welcomeTimer = setInterval(() => {
    void safe('welcome', () => runWelcomePoll(client));
    void safe('backfill', () => runBackfillPoll(client));
    void safe('blocklist', () => enforceBlocks(client));
  }, WELCOME_POLL_MS);
  heartbeatTimer = setInterval(() => void heartbeat(client), HEARTBEAT_MS);
  console.log(
    '[scheduler] started (persisted job clock, check tick 15m; welcome poll 60s; heartbeat 15m)',
  );
}

/**
 * Alert thresholds. A heartbeat that only writes to stdout on a host nobody
 * tails is not monitoring — these are the conditions worth waking someone for.
 */
const QUEUE_DEPTH_ALERT = Number(process.env.RECOMPUTE_QUEUE_ALERT) || 5_000;
/** Don't re-alert on the same condition more than once an hour. */
const ALERT_COOLDOWN_MS = 60 * 60_000;
const lastAlertAt = new Map<string, number>();

function shouldAlert(key: string): boolean {
  const now = Date.now();
  if (now - (lastAlertAt.get(key) ?? 0) < ALERT_COOLDOWN_MS) return false;
  lastAlertAt.set(key, now);
  return true;
}

async function heartbeat(client: Client): Promise<void> {
  // §7.9 — periodic liveness + queue-depth signal for monitoring.
  let depth = -1;
  let dbOk = true;
  try {
    depth = await recomputeQueueDepth(db);
  } catch (err) {
    dbOk = false;
    log.error('heartbeat could not reach the database', { err });
  }

  const ingestStats = ingestLimiter?.stats();

  log.info('heartbeat', {
    guilds: client.guilds.cache.size,
    recomputeQueueDepth: depth,
    aiJudgeQueueDepth: aiJudgeEnabled() ? aiJudgeQueueDepth() : undefined,
    ingestInFlight: ingestStats?.inFlight,
    ingestQueued: ingestStats?.queued,
    ingestShed: ingestStats?.shed,
    dbOk,
    wsPing: client.ws.ping,
  });

  // Shedding means messages are going unscored right now. It is survivable by
  // design, but it is never normal, and it is invisible from outside the
  // process — nobody files a bug for a score that was silently never awarded.
  if (ingestStats && ingestStats.shed > lastShedSeen) {
    const delta = ingestStats.shed - lastShedSeen;
    lastShedSeen = ingestStats.shed;
    if (shouldAlert('ingest-shed')) {
      await sendAdminAlert({
        title: '⚠️ Ingest over capacity — messages going unscored',
        description:
          `${delta.toLocaleString()} event(s) shed since the last heartbeat ` +
          `(${ingestStats.shed.toLocaleString()} total). The bot is receiving events ` +
          'faster than the database can absorb them. Check database latency first — ' +
          'the bot should be in the same region as Postgres.',
        color: ALERT_COLORS.danger,
      });
    }
  }

  if (!dbOk && shouldAlert('db-unreachable')) {
    await sendAdminAlert({
      title: '🚨 Bot cannot reach the database',
      description: 'The recompute queue depth probe failed. Scoring is likely stalled.',
      color: ALERT_COLORS.danger,
    });
  }

  // A backlog that keeps growing means recomputes are failing or too slow —
  // scores silently stop reflecting reality, which nobody notices from outside.
  if (depth > QUEUE_DEPTH_ALERT && shouldAlert('queue-depth')) {
    await sendAdminAlert({
      title: '⚠️ Recompute backlog is growing',
      description: `${depth.toLocaleString()} members are queued for recompute (threshold ${QUEUE_DEPTH_ALERT.toLocaleString()}). Scores are falling behind.`,
      color: ALERT_COLORS.warn,
    });
  }
}

export function stopScheduler(): void {
  if (checkTimer) clearInterval(checkTimer);
  if (welcomeTimer) clearInterval(welcomeTimer);
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  checkTimer = null;
  welcomeTimer = null;
  heartbeatTimer = null;
}
