/**
 * Event: messageUpdate (§4.3).
 *
 * Re-score only within a 5-minute edit window; beyond that, store updated text
 * but do not re-score quality (prevents late edits from gaming the score).
 *
 * Within the window the edit is scored by exactly the same rules as the
 * original post — see `scoreMessage`. It previously used a local copy of the
 * arithmetic that omitted the flooding multiplier and the fake-helpful gate,
 * which made "flood the channel, then edit each message" a way to convert
 * throttled messages back into full-credit ones.
 */

import type { Message, PartialMessage } from 'discord.js';
import { contentHash } from '@dcrep/shared';
import { QUALITY } from '@dcrep/scoring';
import {
  channelMessageCount24h,
  db,
  getContributionByMessage,
  getServerMemberById,
  isDuplicateForMember,
  rescoreContribution,
  resolveServer,
  updateContributionText,
} from '@dcrep/db';
import { extractFeatures } from '../lib/feature-extract.js';
import { scoreMessage } from '../lib/score-message.js';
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
  if (!message || message.author.bot || message.webhookId || !message.content) return;

  const contribution = await getContributionByMessage(db, message.id);
  if (!contribution) return;
  // A voided contribution (deleted message, detected duplicate) must stay
  // voided — re-scoring one would quietly resurrect its points.
  if (contribution.voided) return;

  const hash = contentHash(message.content);
  const withinWindow = Date.now() - contribution.scoredAt.getTime() <= EDIT_WINDOW_MS;
  if (!withinWindow) {
    // §4.3 — beyond the window, keep stored text current but don't re-score.
    await updateContributionText(db, message.id, message.content, hash);
    return;
  }

  // §privacy — a member who opted out after posting is not re-scored. Their
  // stored text still tracks the edit above so retention stays honest.
  const author = await getServerMemberById(db, contribution.serverMemberId);
  if (author?.optedOut) return;

  const server = await resolveServer(db, guildInput(message.guild));
  const { type: channelType, weight: channelWeight } = await resolveChannel(server.id, message);
  const features = extractFeatures({
    content: message.content,
    isThreadReply: message.channel.isThread(),
    mentionsCount: message.mentions.users.size,
  });

  const [isDuplicate, todayIncludingThis] = await Promise.all([
    isDuplicateForMember(db, contribution.serverMemberId, hash, QUALITY.originalityWindowHours),
    channelMessageCount24h(db, contribution.serverMemberId, message.channelId),
  ]);

  const { quality, type } = scoreMessage({
    content: message.content,
    channelType,
    channelWeight,
    features,
    isDuplicate,
    // This message's own row already exists on the update path, so the count
    // includes it — the create path's count does not. Subtract to match.
    priorTodayInChannel: todayIncludingThis - 1,
    serverMemberId: contribution.serverMemberId,
    postedAt: contribution.scoredAt,
  });

  await rescoreContribution(db, message.id, quality, features, hash, message.content, type);
  queueRecompute(contribution.serverMemberId);
}
