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
  markWelcomeSent,
  serversAwaitingWelcome,
  serversWithAnnouncement,
} from '@dcrep/db';
import { leaderboardEmbed } from '../utils/embeds.js';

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
