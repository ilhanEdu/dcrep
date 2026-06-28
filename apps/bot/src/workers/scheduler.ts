/**
 * Lightweight scheduler (§4.13).
 *
 * A daily tick drives decay, DM summaries, cleanup/retention, and (gated) the
 * weekly digest + monthly archetype recompute. A separate fast tick handles the
 * setup welcome poll so it feels responsive after the web setup wizard.
 * (setInterval maxes out at ~24.8 days, so long intervals use a daily tick + gate.)
 */

import type { Client } from 'discord.js';
import { db, recomputeQueueDepth } from '@dcrep/db';
import { runDecay } from './decay-worker.js';
import { runArchetypes } from './archetype-worker.js';
import { runCleanup } from './cleanup-worker.js';
import { runBackfillPoll, runWeeklyDigest, runWelcomePoll } from './digest-worker.js';
import { enforceBlocks, runExpiryDowngrade, runMemberCapNotices } from './billing-worker.js';
import { flushDailySummaries } from '../utils/dm-notifier.js';

const DAY_MS = 24 * 60 * 60_000;
const ARCHETYPE_INTERVAL_MS = 30 * DAY_MS;
const DIGEST_INTERVAL_MS = 7 * DAY_MS;
const WELCOME_POLL_MS = 60_000;
const HEARTBEAT_MS = 15 * 60_000;

let dailyTimer: NodeJS.Timeout | null = null;
let welcomeTimer: NodeJS.Timeout | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;
let lastArchetypeRun = 0;
let lastDigestRun = 0;

async function dailyTick(client: Client): Promise<void> {
  await safe('decay', () => runDecay());
  await safe('cleanup', () => runCleanup());
  await safe('plan-expiry', () => runExpiryDowngrade());
  await safe('dm-summary', async () => {
    await flushDailySummaries(client);
    return 'flushed';
  });
  if (Date.now() - lastDigestRun >= DIGEST_INTERVAL_MS) {
    lastDigestRun = Date.now();
    await safe('weekly-digest', () => runWeeklyDigest(client));
    await safe('member-cap-notice', () => runMemberCapNotices(client));
  }
  if (Date.now() - lastArchetypeRun >= ARCHETYPE_INTERVAL_MS) {
    lastArchetypeRun = Date.now();
    await safe('archetypes', () => runArchetypes());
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
  // Don't run the weekly/monthly jobs immediately on boot.
  lastArchetypeRun = Date.now();
  lastDigestRun = Date.now();
  dailyTimer = setInterval(() => void dailyTick(client), DAY_MS);
  welcomeTimer = setInterval(() => {
    void safe('welcome', () => runWelcomePoll(client));
    void safe('backfill', () => runBackfillPoll(client));
    void safe('blocklist', () => enforceBlocks(client));
  }, WELCOME_POLL_MS);
  // Run plan-expiry + blocklist once shortly after boot (don't wait a full day).
  setTimeout(() => {
    void safe('plan-expiry', () => runExpiryDowngrade());
    void safe('blocklist', () => enforceBlocks(client));
  }, 10_000);
  heartbeatTimer = setInterval(() => void heartbeat(client), HEARTBEAT_MS);
  console.log('[scheduler] started (daily tick; weekly digest; archetypes ~monthly; welcome poll 60s; heartbeat 15m)');
}

async function heartbeat(client: Client): Promise<void> {
  // §7.9 — periodic liveness + queue-depth signal for monitoring.
  let depth = -1;
  try {
    depth = await recomputeQueueDepth(db);
  } catch {
    /* db unreachable — still log liveness */
  }
  console.log(`[heartbeat] alive · guilds=${client.guilds.cache.size} · recompute_queue=${depth}`);
}

export function stopScheduler(): void {
  if (dailyTimer) clearInterval(dailyTimer);
  if (welcomeTimer) clearInterval(welcomeTimer);
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  dailyTimer = null;
  welcomeTimer = null;
  heartbeatTimer = null;
}
