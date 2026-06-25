/**
 * 30-day history backfill (§6.5). When dcRep joins a server, score up to 30
 * days of recent messages per text channel so reputation isn't a blank slate.
 *
 * Best-effort and rate-limit friendly: sequential, capped per channel, skips
 * bots/webhooks and any message already recorded (safe to re-run).
 */

import { ChannelType, type Client, type Guild, type Message } from 'discord.js';
import { contentHash } from '@dcrep/shared';
import { QUALITY, scoreContributionQuality } from '@dcrep/scoring';
import {
  db,
  getContributionByMessage,
  isDuplicateForMember,
  recordContribution,
  resolveContext,
  touchActivity,
} from '@dcrep/db';
import { extractFeatures } from '../lib/feature-extract.js';
import { resolveChannel } from '../lib/channel.js';
import { guildInput, userInput } from '../lib/discord-map.js';
import { queueRecompute } from '../services/score-service.js';

const WINDOW_DAYS = 30;
const MAX_PER_CHANNEL = 300;

export async function runBackfill(_client: Client, guild: Guild): Promise<{ channels: number; scored: number }> {
  const cutoff = Date.now() - WINDOW_DAYS * 86_400_000;
  const channels = await guild.channels.fetch().catch(() => null);
  if (!channels) return { channels: 0, scored: 0 };

  let scored = 0;
  let channelCount = 0;

  for (const channel of channels.values()) {
    if (!channel || channel.type !== ChannelType.GuildText) continue;
    channelCount++;
    let before: string | undefined;
    let fetched = 0;

    outer: while (fetched < MAX_PER_CHANNEL) {
      const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
      if (!batch || batch.size === 0) break;
      for (const message of batch.values()) {
        if (message.createdTimestamp < cutoff) break outer;
        fetched++;
        if (await scoreHistoricalMessage(message)) scored++;
      }
      before = batch.last()?.id;
      if (!before) break;
    }
  }
  return { channels: channelCount, scored };
}

async function scoreHistoricalMessage(message: Message): Promise<boolean> {
  if (message.author.bot || message.webhookId) return false;
  if (!message.inGuild() || !message.content?.trim()) return false;
  // Skip if already recorded (idempotent re-runs).
  if (await getContributionByMessage(db, message.id)) return false;

  const { server, serverMember } = await resolveContext(db, guildInput(message.guild), userInput(message.author));
  if (serverMember.optedOut) return false;

  const { type: channelType, weight: channelWeight } = await resolveChannel(server.id, message);
  if (channelType === 'excluded') return false;

  const isThread = message.channel.isThread();
  const features = extractFeatures({ content: message.content, isThreadReply: isThread, mentionsCount: message.mentions.users.size });
  const hash = contentHash(message.content);
  const isDuplicate = await isDuplicateForMember(db, serverMember.id, hash, QUALITY.originalityWindowHours);
  let quality = scoreContributionQuality({ content: message.content, channelType, features, isDuplicate });
  if (channelWeight !== 1) quality = Math.round(quality * channelWeight);

  await recordContribution(db, {
    serverMemberId: serverMember.id,
    channelDiscordId: message.channelId,
    channelType,
    messageDiscordId: message.id,
    contentHash: hash,
    content: message.content,
    features,
    qualityScore: quality,
    type: channelType === 'help' && isThread ? 'help_answer' : 'message',
  });
  await touchActivity(db, serverMember.id);
  queueRecompute(serverMember.id);
  return true;
}
