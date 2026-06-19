/**
 * Event: messageCreate (§4.1).
 *
 * ignore bots/webhooks → resolve member → extract features → content hash →
 * originality check → quality score → spam-burst check → persist Contribution
 * Object → enqueue async score recompute.
 */

import type { Message } from 'discord.js';
import { contentHash } from '@dcrep/shared';
import { scoreContributionQuality } from '@dcrep/scoring';
import { detectSpamBurst } from '@dcrep/anti-gaming';
import {
  db,
  isDuplicateForMember,
  recordContribution,
  resolveContext,
  touchActivity,
} from '@dcrep/db';
import { extractFeatures } from '../lib/feature-extract.js';
import { resolveChannelType } from '../lib/channel.js';
import { guildInput, userInput } from '../lib/discord-map.js';
import { QUALITY } from '@dcrep/scoring';
import { queueRecompute } from '../services/score-service.js';

export async function onMessageCreate(message: Message): Promise<void> {
  // §4.14 — ignore all bot and webhook messages.
  if (message.author.bot || message.webhookId) return;
  if (!message.inGuild()) return;
  if (!message.content || message.content.trim().length === 0) return;

  const { server, serverMember } = await resolveContext(
    db,
    guildInput(message.guild),
    userInput(message.author),
  );
  if (serverMember.optedOut) return; // §privacy — opted-out members aren't scored

  const channelType = await resolveChannelType(message);
  if (channelType === 'excluded') return;

  const features = extractFeatures({
    content: message.content,
    isThreadReply: message.channel.isThread(),
    mentionsCount: message.mentions.users.size,
  });
  const hash = contentHash(message.content);
  const isDuplicate = await isDuplicateForMember(
    db,
    serverMember.id,
    hash,
    QUALITY.originalityWindowHours,
  );

  const quality = scoreContributionQuality({
    content: message.content,
    channelType,
    features,
    isDuplicate,
  });

  // §4.1 — spam-burst check (placeholder window uses this message only; the
  // worker path will batch the member's recent short messages from storage).
  const burst = detectSpamBurst(message.author.id, [
    { at: message.createdAt, length: features.length, channelType },
  ]);

  await recordContribution(db, {
    serverMemberId: serverMember.id,
    channelDiscordId: message.channelId,
    channelType,
    messageDiscordId: message.id,
    contentHash: hash,
    features,
    qualityScore: quality,
    type: channelType === 'help' && features.isThreadReply ? 'help_answer' : 'message',
  });

  await touchActivity(db, serverMember.id);
  queueRecompute(serverMember.id);

  void server;
  void burst; // TODO: persist burst flag + penalty once recent-message history is queried
}
