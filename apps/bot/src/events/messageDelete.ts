/**
 * Event: messageDelete (§4.2) — void all contributions for the message and
 * recompute the affected member(s) so reputation reflects the removal.
 */

import type { Message, PartialMessage } from 'discord.js';
import { db, voidContributionsByMessage } from '@dcrep/db';
import { queueRecompute } from '../services/score-service.js';

export async function onMessageDelete(message: Message | PartialMessage): Promise<void> {
  const affected = await voidContributionsByMessage(db, message.id);
  for (const serverMemberId of affected) queueRecompute(serverMemberId);
}
