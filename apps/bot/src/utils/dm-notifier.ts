/**
 * DM notifier with daily batching (§4.10).
 *
 * Tier-change / penalty / endorsement DMs are sent directly until a member hits
 * 5 DMs in a day, after which further notifications are accumulated and flushed
 * as a single daily summary. DMs are best-effort — a closed-DM user never breaks
 * the event loop.
 */

import type { Client } from 'discord.js';
import { dayKey } from '@dcrep/shared';

const DAILY_DIRECT_LIMIT = 5;

interface DayState {
  day: string;
  sent: number;
  pending: string[];
}

const state = new Map<string, DayState>();

function today(userId: string, now: Date): DayState {
  const day = dayKey(now);
  const cur = state.get(userId);
  if (!cur || cur.day !== day) {
    const fresh: DayState = { day, sent: 0, pending: [] };
    state.set(userId, fresh);
    return fresh;
  }
  return cur;
}

export async function notify(
  client: Client,
  discordUserId: string,
  message: string,
  now: Date = new Date(),
): Promise<void> {
  const s = today(discordUserId, now);
  if (s.sent >= DAILY_DIRECT_LIMIT) {
    s.pending.push(message); // batched into the daily summary
    return;
  }
  s.sent += 1;
  await sendDM(client, discordUserId, message);
}

/**
 * Flush batched notifications as one summary DM (call from a daily worker).
 *
 * Also evicts finished days. `state` is keyed by user id and was only ever
 * written to — a process that has DM'd a million members held a million
 * entries forever, on a 512MB instance. An entry whose day has rolled over and
 * whose pending list is empty carries no information.
 */
export async function flushDailySummaries(client: Client, now: Date = new Date()): Promise<void> {
  const day = dayKey(now);
  for (const [userId, s] of state) {
    if (s.pending.length > 0) {
      const summary = ['**Your dcRep daily summary**', ...s.pending.map((m) => `• ${m}`)].join('\n');
      await sendDM(client, userId, summary);
      s.pending = [];
    }
    if (s.day !== day) state.delete(userId);
  }
}

/** Tracked users, for the heartbeat log. */
export function dmNotifierStateSize(): number {
  return state.size;
}

async function sendDM(client: Client, userId: string, content: string): Promise<void> {
  try {
    const user = await client.users.fetch(userId);
    await user.send(content);
  } catch {
    // Member has DMs closed or blocked the bot — ignore.
  }
}
