/**
 * /profile [user]  — public reputation profile
 * /rep [user]      — alias, ephemeral
 * /myrep           — your own profile, ephemeral
 */

import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { db, getProfile, getRank, resolveContext } from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { repCard } from '../utils/embeds.js';
import type { Command } from './_shared.js';

async function renderProfile(
  interaction: ChatInputCommandInteraction,
  targetUserId: string,
  ephemeral: boolean,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.editReply({ content: 'Use this in a server.' });
    return;
  }
  void ephemeral; // ephemerality is set by the centralized deferReply

  const target = interaction.options.getUser('user') ?? interaction.user;
  // Resolve the server (and ensure both invoker + target have rows).
  const { server } = await resolveContext(db, guildInput(interaction.guild), userInput(interaction.user));
  await resolveContext(db, guildInput(interaction.guild), userInput(target));

  const profile = await getProfile(db, server.id, targetUserId);
  if (!profile) {
    await interaction.editReply({ content: 'No reputation data yet — start contributing and check back soon.' });
    return;
  }
  if (profile.optedOut && targetUserId !== interaction.user.id) {
    await interaction.editReply({ content: 'This member has opted out of public reputation.' });
    return;
  }
  const rank = await getRank(db, profile.serverMemberId);
  const card = repCard(profile, rank ?? undefined);
  await interaction.editReply({ embeds: [card.embed], components: card.components });
}

export const profileCommand: Command = {
  ephemeral: false,
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('Show a member’s dcRep reputation profile')
    .addUserOption((o) => o.setName('user').setDescription('Member to view').setRequired(false)),
  async execute(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    await renderProfile(interaction, target.id, false);
  },
};

export const repCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('rep')
    .setDescription('Quick reputation lookup (only you see it)')
    .addUserOption((o) => o.setName('user').setDescription('Member to view').setRequired(false)),
  async execute(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    await renderProfile(interaction, target.id, true);
  },
};

export const myrepCommand: Command = {
  data: new SlashCommandBuilder().setName('myrep').setDescription('Show your own reputation profile'),
  async execute(interaction) {
    await renderProfile(interaction, interaction.user.id, true);
  },
};
