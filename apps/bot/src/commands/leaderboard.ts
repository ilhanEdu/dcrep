/**
 * /leaderboard [type] — server reputation leaderboards.
 */

import { SlashCommandBuilder } from 'discord.js';
import { db, getLeaderboard, type LeaderboardType } from '@dcrep/db';
import { contextFor, type Command } from './_shared.js';
import { leaderboardEmbed } from '../utils/embeds.js';

const TYPES: { name: string; value: LeaderboardType; title: string }[] = [
  { name: 'Top Reputation', value: 'top', title: '🏆 Top Reputation' },
  { name: 'Most Endorsed', value: 'most_endorsed', title: '🤝 Most Endorsed' },
  { name: 'Helpers', value: 'helpers', title: '🛟 Top Helpers' },
  { name: 'Researchers', value: 'researchers', title: '🔬 Top Researchers' },
  { name: 'Rising Stars', value: 'rising', title: '⭐ Rising Stars' },
  { name: 'Legends', value: 'legends', title: '👑 All-Time Legends' },
];

export const leaderboardCommand: Command = {
  ephemeral: false,
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Show a dcRep leaderboard')
    .addStringOption((o) =>
      o
        .setName('type')
        .setDescription('Leaderboard type')
        .addChoices(...TYPES.map((t) => ({ name: t.name, value: t.value }))),
    ),
  async execute(interaction) {
    const ctx = await contextFor(interaction);
    if (!ctx) {
      await interaction.editReply({ content: 'Use this in a server.' });
      return;
    }
    // Query the validated value, not the raw option: `meta` already falls back
    // to a known type, so passing the unchecked cast through to the query was
    // the one path that could reach it with a value not in this list.
    const raw = interaction.options.getString('type');
    const meta = TYPES.find((t) => t.value === raw) ?? TYPES[0]!;
    const rows = await getLeaderboard(db, ctx.server.id, meta.value, 10);
    await interaction.editReply({ embeds: [leaderboardEmbed(meta.title, rows)] });
  },
};
