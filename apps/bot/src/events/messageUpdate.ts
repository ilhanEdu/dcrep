/**
 * Event: messageUpdate (§4.3).
 *
 * Re-score only within a 5-minute edit window; beyond that, store updated text
 * but do not re-score quality (prevents late edits from gaming the score).
 */

import type { Message, PartialMessage } from 'discord.js';
import { contentHash } from '@dcrep/shared';
import { scoreContributionQuality, QUALITY } from '@dcrep/scoring';
import {
  db,
  getContributionByMessage,
  isDuplicateForMember,
  rescoreContribution,
  resolveServer,
  updateContributionText,
} from '@dcrep/db';
import { extractFeatures } from '../lib/feature-extract.js';
import { resolveChannel } from '../lib/channel.js';
import { guildInput } from '../lib/discord-map.js';
import { queueRecompute } from '../services/score-service.js';

const EDIT_WINDOW_MS = 5 * 60_000;

export async function onMessageUpdate(
  _oldMessage: Message | PartialMessage,
  newMessage: Message | PartialMessage,
): Promise<void> {
  if (!newMessage.inGuild()) return;
  const message = newMessage.partial ? await newMessage.fetch().catch(() => null) : newMessage;
  if (!message || message.author.bot || !message.content) return;

  const contribution = await getContributionByMessage(db, message.id);
  if (!contribution) return;

  const hash = contentHash(message.content);
  const withinWindow = Date.now() - contribution.scoredAt.getTime() <= EDIT_WINDOW_MS;
  if (!withinWindow) {
    // §4.3 — beyond the window, keep stored text current but don't re-score.
    await updateContributionText(db, message.id, message.content, hash);
    return;
  }

  const server = await resolveServer(db, guildInput(message.guild));
  const { type: channelType, weight: channelWeight } = await resolveChannel(server.id, message);
  const features = extractFeatures({
    content: message.content,
    isThreadReply: message.channel.isThread(),
    mentionsCount: message.mentions.users.size,
  });
  const isDuplicate = await isDuplicateForMember(
    db,
    contribution.serverMemberId,
    hash,
    QUALITY.originalityWindowHours,
  );
  let quality = scoreContributionQuality({ content: message.content, channelType, features, isDuplicate });
  if (channelWeight !== 1) quality = Math.round(quality * channelWeight);

  await rescoreContribution(db, message.id, quality, features, hash, message.content);
  queueRecompute(contribution.serverMemberId);
}
