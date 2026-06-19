/**
 * Event: messageCreate.
 *
 * Pipeline (per plan §4.1):
 *   ignore bots/webhooks → extract features → content hash → quality score →
 *   spam-burst / duplicate / flooding checks → persist Contribution Object →
 *   enqueue async score recompute.
 *
 * This scaffold runs the synchronous, deterministic half (feature extraction +
 * quality scoring + spam-burst check). The DB persistence and queue enqueue are
 * marked as TODOs to be filled in once the bot has a live DB/Redis connection.
 */

import type { Message } from 'discord.js';
import { contentHash } from '@dcrep/shared';
import { scoreContributionQuality } from '@dcrep/scoring';
import { detectSpamBurst } from '@dcrep/anti-gaming';
import { extractFeatures } from '../lib/feature-extract.js';
import { resolveChannelType } from '../lib/channel.js';

export async function onMessageCreate(message: Message): Promise<void> {
  // §4.14 — ignore all bot and webhook messages.
  if (message.author.bot || message.webhookId) return;
  if (!message.inGuild()) return;

  const features = extractFeatures({
    content: message.content,
    isThreadReply: message.channel.isThread(),
    mentionsCount: message.mentions.users.size,
  });

  const channelType = await resolveChannelType(message);
  const hash = contentHash(message.content);

  const quality = scoreContributionQuality({
    content: message.content,
    channelType,
    features,
    // TODO: set from a content-hash lookup within the 24h originality window.
    isDuplicate: false,
  });

  // §4.1 — spam-burst check needs the member's recent short messages.
  // TODO: fetch from DB/Redis; placeholder uses just this message.
  const burst = detectSpamBurst(message.author.id, [
    { at: message.createdAt, length: features.length, channelType },
  ]);

  // TODO: persist Contribution Object { serverMemberId, channelType, hash,
  //   features, quality, type } and enqueue a score-recompute job.
  void hash;
  void burst;

  if (process.env.NODE_ENV !== 'production') {
    console.debug(
      `[msg] ${message.author.tag} in #${channelType} → Q=${quality}${burst.flagged ? ' (burst)' : ''}`,
    );
  }
}
