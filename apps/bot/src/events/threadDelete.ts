/**
 * Event: threadDelete (§16 #15) — a thread shares its id with its starter
 * message, so void that contribution (and its discussion/reach impact) and
 * recompute the author.
 */

import type { ThreadChannel } from 'discord.js';
import { db, getContributionByMessage, voidContributionsByMessage } from '@dcrep/db';
import { queueRecompute } from '../services/score-service.js';

export async function onThreadDelete(thread: ThreadChannel): Promise<void> {
  const starter = await getContributionByMessage(db, thread.id);
  if (!starter) return;
  const affected = await voidContributionsByMessage(db, thread.id);
  for (const id of affected) queueRecompute(id);
}
