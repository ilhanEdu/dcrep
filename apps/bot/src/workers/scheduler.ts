/**
 * Lightweight scheduler (§4.13).
 *
 * A single daily tick drives all periodic jobs. Decay + DM-summary run every
 * tick; the archetype recompute is gated to ~monthly via elapsed tracking.
 * (setInterval maxes out at ~24.8 days, so a multi-week interval can't be a raw
 * timer — hence the daily tick + gate.)
 */

import type { Client } from 'discord.js';
import { runDecay } from './decay-worker.js';
import { runArchetypes } from './archetype-worker.js';
import { flushDailySummaries } from '../utils/dm-notifier.js';

const DAY_MS = 24 * 60 * 60_000;
const ARCHETYPE_INTERVAL_MS = 30 * DAY_MS;

let dailyTimer: NodeJS.Timeout | null = null;
let lastArchetypeRun = 0;

async function dailyTick(client: Client): Promise<void> {
  await safe('decay', () => runDecay());
  await safe('dm-summary', async () => {
    await flushDailySummaries(client);
    return 'flushed';
  });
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
  lastArchetypeRun = Date.now(); // don't run archetypes immediately on boot
  dailyTimer = setInterval(() => void dailyTick(client), DAY_MS);
  console.log('[scheduler] started (daily tick; archetypes ~monthly)');
}

export function stopScheduler(): void {
  if (dailyTimer) clearInterval(dailyTimer);
  dailyTimer = null;
}
