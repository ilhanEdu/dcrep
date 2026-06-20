/**
 * Event: threadCreate (§4.6).
 *
 * When a thread is started from a message, that message is the thread's
 * "starter" and its id equals the thread id. The "sparked discussion" (>= 3
 * distinct repliers) and "thread reach" (>= 10 replies) bonuses accrue on the
 * starter contribution as replies arrive — see `bumpThreadEngagement`, called
 * from messageCreate for every message posted inside the thread.
 *
 * Nothing is counted at creation time (no replies yet); this handler just
 * recomputes the starter's author when the thread maps to a tracked
 * contribution, so the thread is reflected promptly.
 */

import type { ThreadChannel } from 'discord.js';
import { db, getContributionByMessage } from '@dcrep/db';
import { queueRecompute } from '../services/score-service.js';

export async function onThreadCreate(thread: ThreadChannel): Promise<void> {
  const starter = await getContributionByMessage(db, thread.id);
  if (starter) queueRecompute(starter.serverMemberId);

  if (process.env.NODE_ENV !== 'production') {
    console.debug(`[thread] created: ${thread.name} (${thread.id})`);
  }
}
