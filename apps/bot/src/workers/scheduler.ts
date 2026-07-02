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
import { db, getJobLastRuns, markJobRun, recomputeQueueDepth } from '@dcrep/db';
import { runDecay } from './decay-worker.js';
import { runArchetypes } from './archetype-worker.js';
import { runCleanup } from './cleanup-worker.js';
import { runBackfillPoll, runWeeklyDigest, runWelcomePoll } from './digest-worker.js';
import { enforceBlocks, runExpiryDowngrade, runMemberCapNotices } from './billing-worker.js';
import { flushDailySummaries } from '../utils/dm-notifier.js';
import { aiJudgeEnabled, aiJudgeQueueDepth } from '../services/ai-judge-service.js';

const DAY_MS = 24 * 60 * 60_000;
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
  { name: 'cleanup', intervalMs: DAY_MS, run: () => runCleanup() },
  { name: 'plan-expiry', intervalMs: DAY_MS, run: () => runExpiryDowngrade() },
  { name: 'dm-summary', intervalMs: DAY_MS, run: (c) => flushDailySummaries(c) },
  { name: 'weekly-digest', intervalMs: 7 * DAY_MS, run: (c) => runWeeklyDigest(c) },
  { name: 'member-cap-notice', intervalMs: 7 * DAY_MS, run: (c) => runMemberCapNotices(c) },
  { name: 'archetypes', intervalMs: 30 * DAY_MS, run: () => runArchetypes() },
];

let checkTimer: NodeJS.Timeout | null = null;
let welcomeTimer: NodeJS.Timeout | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;
let checking = false;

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
  try {
    const r = await fn();
    console.log(`[worker:${label}]`, r ?? 'ok');
  } catch (err) {
    console.error(`[worker:${label}] failed:`, err);
  }
}

export function startScheduler(client: Client): void {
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

async function heartbeat(client: Client): Promise<void> {
  // §7.9 — periodic liveness + queue-depth signal for monitoring.
  let depth = -1;
  try {
    depth = await recomputeQueueDepth(db);
  } catch {
    /* db unreachable — still log liveness */
  }
  const ai = aiJudgeEnabled() ? ` · ai_judge_queue=${aiJudgeQueueDepth()}` : '';
  console.log(`[heartbeat] alive · guilds=${client.guilds.cache.size} · recompute_queue=${depth}${ai}`);
}

export function stopScheduler(): void {
  if (checkTimer) clearInterval(checkTimer);
  if (welcomeTimer) clearInterval(welcomeTimer);
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  checkTimer = null;
  welcomeTimer = null;
  heartbeatTimer = null;
}
