/**
 * Event: messageDeleteBulk (§4.2).
 *
 * A moderator purging a channel — the single most common way spam is removed —
 * arrives as one `messageDeleteBulk` event, not as N `messageDelete` events.
 * With no handler for it, a purged spammer kept every point their deleted
 * messages had earned, which is the exact outcome the product exists to
 * prevent. Void the whole batch in one statement and recompute the authors.
 */

import type { Message, PartialMessage, ReadonlyCollection, Snowflake } from 'discord.js';
import { db, voidContributionsByMessages } from '@dcrep/db';
import { queueRecompute } from '../services/score-service.js';

export async function onMessageDeleteBulk(
  messages: ReadonlyCollection<Snowflake, Message<true> | PartialMessage<true>>,
): Promise<void> {
  const ids = [...messages.keys()];
  if (ids.length === 0) return;

  const affected = await voidContributionsByMessages(db, ids);
  for (const serverMemberId of affected) queueRecompute(serverMemberId);

  if (affected.length > 0) {
    console.log(
      `[bulk-delete] voided contributions for ${ids.length} message(s); recomputing ${affected.length} member(s)`,
    );
  }
}
