/**
 * In-channel notifications (§6.10).
 *
 *  - runWeeklyDigest: posts a Top-Reputation leaderboard to each server's
 *    announcement channel (weekly).
 *  - runWelcomePoll: posts a one-time welcome to servers that just finished the
 *    setup wizard (the web app sets setupComplete; the bot posts it).
 */

import { EmbedBuilder, type Client } from 'discord.js';
import {
  db,
  getLeaderboard,
  markBackfilled,
  markWelcomeSent,
  serversAwaitingBackfill,
  serversAwaitingWelcome,
  serversWithAnnouncement,
  trackFunnelEvent,
} from '@dcrep/db';
import { leaderboardEmbed } from '../utils/embeds.js';
import { runBackfill } from './backfill.js';

async function postEmbed(client: Client, channelId: string, embed: EmbedBuilder): Promise<boolean> {
  try {
    const channel = await client.channels.fetch(channelId);
    if (channel && channel.isTextBased() && 'send' in channel) {
      await channel.send({ embeds: [embed] });
      return true;
    }
  } catch {
    // Missing access / deleted channel — skip.
  }
  return false;
}

export async function runWeeklyDigest(client: Client): Promise<{ posted: number }> {
  const targets = await serversWithAnnouncement(db);
  let posted = 0;
  for (const s of targets) {
    const rows = await getLeaderboard(db, s.id, 'top', 10);
    if (rows.length === 0) continue;
    const embed = leaderboardEmbed('🏆 Weekly Top Reputation', rows).setFooter({
      text: 'Powered by dcRep · reputation that rewards quality.',
    });
    if (await postEmbed(client, s.announcementChannelId, embed)) posted++;
  }
  return { posted };
}

/**
 * After an admin completes the setup wizard, backfill the last 30 days of
 * history once (§6.5). Runs independently of the announcement/welcome flow.
 */
/**
 * Guards against overlapping backfills.
 *
 * This poll runs every 60 seconds, but a single backfill can run for tens of
 * minutes (up to 5000 paged REST fetches with a delay between each). Marking a
 * server backfilled up-front stops the *same* server being picked up twice, but
 * nothing stopped a later tick starting a *different* server's backfill
 * alongside it — so a launch day where ten admins finish setup together meant
 * ten concurrent history replays sharing one 10-connection pool and one REST
 * bucket on a 512MB instance. They now queue behind each other.
 */
let backfillRunning = false;

export async function runBackfillPoll(client: Client): Promise<{ backfilled: number }> {
  if (backfillRunning) return { backfilled: 0 };
  backfillRunning = true;
  try {
    const pending = await serversAwaitingBackfill(db);
    let backfilled = 0;
    for (const s of pending) {
      const guild = await client.guilds.fetch(s.discordGuildId).catch(() => null);
      if (!guild) continue;
      // Mark first so a long/failed backfill can't loop every tick.
      await markBackfilled(db, s.id);
      try {
        const result = await runBackfill(client, guild);
        console.log(`[backfill] ${guild.name} (${guild.id}) on setup completion:`, result);
        void trackFunnelEvent(db, 'backfill_completed', s.id, result as unknown as Record<string, unknown>);
        backfilled++;
      } catch (err) {
        // Already marked, so this server won't retry — but the remaining
        // servers in the batch must still get theirs.
        console.error(`[backfill] ${guild.id} failed:`, err);
      }
    }
    return { backfilled };
  } finally {
    backfillRunning = false;
  }
}

export async function runWelcomePoll(client: Client): Promise<{ welcomed: number }> {
  const pending = await serversAwaitingWelcome(db);
  let welcomed = 0;
  for (const s of pending) {
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('👋 dcRep is now live in this server')
      .setDescription(
        [
          'Reputation here rewards **contribution quality**, not message volume.',
          '',
          '• Earn reputation by posting substance, helping others, and sparking discussion.',
          '• Climb seven tiers — roles are assigned automatically.',
          '• Use `/profile` to see your standing and `/leaderboard` for the rankings.',
          '',
          '🔒 dcRep analyzes public messages in this server to score contribution quality. Prefer not to be scored? Opt out anytime with `/preferences` — no questions asked.',
        ].join('\n'),
      )
      .setFooter({ text: 'Anti-gaming is always on. Play fair, build real reputation.' });
    if (await postEmbed(client, s.announcementChannelId, embed)) {
      await markWelcomeSent(db, s.id);
      welcomed++;
    }
  }
  return { welcomed };
}
