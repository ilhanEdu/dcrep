/**
 * History backfill (§6.5). When an admin completes setup, score every readable
 * message from the last N days across all channels and threads so each member
 * starts with a real baseline score (not a blank slate). Live events
 * (messageCreate, reactions, endorsements, decay) take over from there.
 *
 * The window defaults to 90 days so onboarding reaches a meaningful slice of
 * history. Raise BACKFILL_WINDOW_DAYS (e.g. 365) to seed reputation from older
 * activity on long-lived or recently-dormant servers.
 *
 * Coverage: text + announcement channels, their active and recently-archived
 * threads, and forum posts (threads). Skips bots/webhooks and any message
 * already recorded (safe to re-run / idempotent).
 *
 * Rate-limit safety: sequential per channel, paced between pages, bounded by a
 * global fetch-call budget, and skips channels the bot can't read. discord.js
 * also self-throttles REST internally. All three knobs are env-tunable:
 *   BACKFILL_WINDOW_DAYS       (default 90)
 *   BACKFILL_MAX_FETCH_CALLS   (default 5000 ≈ up to 500k messages)
 *   BACKFILL_PAGE_DELAY_MS     (default 250)
 */

import {
  ChannelType,
  PermissionsBitField,
  type AnyThreadChannel,
  type Client,
  type Guild,
  type GuildBasedChannel,
  type GuildTextBasedChannel,
  type Message,
} from 'discord.js';
import { contentHash } from '@dcrep/shared';
import { QUALITY } from '@dcrep/scoring';
import {
  db,
  getContributionByMessage,
  isDuplicateForMember,
  recordContribution,
  resolveContext,
  resolveServer,
  syncLastActiveFromContributions,
} from '@dcrep/db';
import { extractFeatures } from '../lib/feature-extract.js';
import { scoreMessage } from '../lib/score-message.js';
import { resolveChannel } from '../lib/channel.js';
import { guildInput, userInput } from '../lib/discord-map.js';
import { queueRecompute } from '../services/score-service.js';

const WINDOW_DAYS = Number(process.env.BACKFILL_WINDOW_DAYS) || 90;
const MAX_FETCH_CALLS = Number(process.env.BACKFILL_MAX_FETCH_CALLS) || 5000;
const PAGE_DELAY_MS = Number(process.env.BACKFILL_PAGE_DELAY_MS) || 250;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Every text-based channel/thread in the guild the bot might read: text and
 * announcement channels, their active + recently-archived threads, and forum
 * posts. De-duplicated.
 */
async function collectScannableChannels(guild: Guild): Promise<GuildTextBasedChannel[]> {
  const out: GuildTextBasedChannel[] = [];
  const seen = new Set<string>();
  const add = (c: GuildBasedChannel | AnyThreadChannel | null | undefined): void => {
    if (c && c.isTextBased() && !seen.has(c.id)) {
      seen.add(c.id);
      out.push(c);
    }
  };

  const channels = await guild.channels.fetch().catch(() => null);
  const threadParents: GuildBasedChannel[] = [];
  if (channels) {
    for (const c of channels.values()) {
      if (!c) continue;
      // Channels that hold messages directly.
      if (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) add(c);
      // Channels that have a thread manager (forums hold posts as threads).
      if ('threads' in c) threadParents.push(c);
    }
  }

  // Active threads across the whole guild (includes live forum posts).
  const active = await guild.channels.fetchActiveThreads().catch(() => null);
  if (active) for (const t of active.threads.values()) add(t);

  // Recently-archived public threads per parent (covers the 30-day window).
  for (const parent of threadParents) {
    if (!('threads' in parent)) continue;
    const archived = await parent.threads.fetchArchived({ limit: 100 }).catch(() => null);
    if (archived) for (const t of archived.threads.values()) add(t);
  }

  return out;
}

export async function runBackfill(
  _client: Client,
  guild: Guild,
): Promise<{ channels: number; scored: number; truncated: boolean }> {
  const cutoff = Date.now() - WINDOW_DAYS * 86_400_000;
  const me = guild.members.me;
  const targets = await collectScannableChannels(guild);

  let scored = 0;
  let channelCount = 0;
  let calls = 0;
  let truncated = false;

  for (const channel of targets) {
    if (calls >= MAX_FETCH_CALLS) {
      truncated = true;
      console.warn(`[backfill] ${guild.id}: hit fetch budget (${MAX_FETCH_CALLS}); stopping early`);
      break;
    }
    // Only scan where the bot can actually view + read history.
    if (
      me &&
      !channel
        .permissionsFor(me)
        ?.has([
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.ReadMessageHistory,
        ])
    ) {
      continue;
    }

    channelCount++;
    let before: string | undefined;

    outer: while (calls < MAX_FETCH_CALLS) {
      const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
      calls++;
      if (!batch || batch.size === 0) break;
      for (const message of batch.values()) {
        if (message.createdTimestamp < cutoff) break outer; // older than the window
        if (await scoreHistoricalMessage(message)) scored++;
      }
      before = batch.last()?.id;
      if (!before || batch.size < 100) break; // reached the start of the channel
      if (PAGE_DELAY_MS > 0) await sleep(PAGE_DELAY_MS);
    }
  }

  // Pull `last_active` back to each member's newest replayed message. Rows the
  // replay created default it to now, so without this every member in a
  // months-dormant server finishes onboarding looking active today.
  if (scored > 0) {
    try {
      const server = await resolveServer(db, guildInput(guild));
      const corrected = await syncLastActiveFromContributions(db, server.id);
      if (corrected > 0) {
        console.log(`[backfill] ${guild.id}: corrected last_active for ${corrected} member(s)`);
      }
    } catch (err) {
      console.error(`[backfill] ${guild.id}: last_active reconciliation failed:`, err);
    }
  }

  return { channels: channelCount, scored, truncated };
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

  // Scored by the same rules as a live message. Backfill previously granted
  // `help_answer` to *any* thread reply in a help channel, with no substance
  // bar — so a replayed history handed help credit to every "thanks!", which is
  // precisely the behaviour the fake-helpful gate exists to deny.
  //
  // Flooding is deliberately not throttled here: the per-channel counter is a
  // trailing-24h measure of *live* posting, and a 90-day replay has no
  // meaningful "today" to measure against.
  const { quality, type } = scoreMessage({
    content: message.content,
    channelType,
    channelWeight,
    features,
    isDuplicate,
    priorTodayInChannel: 0,
    serverMemberId: serverMember.id,
    postedAt: message.createdAt,
  });

  await recordContribution(db, {
    serverMemberId: serverMember.id,
    channelDiscordId: message.channelId,
    channelType,
    messageDiscordId: message.id,
    contentHash: hash,
    content: message.content,
    features,
    qualityScore: quality,
    type,
    scoredAt: message.createdAt,
  });
  // Note: `last_active` is deliberately not touched per message here. Messages
  // arrive newest-first per channel but in arbitrary order across channels, so
  // it is reconciled in one pass at the end of the run — see
  // `syncLastActiveFromContributions`.
  queueRecompute(serverMember.id);
  return true;
}
