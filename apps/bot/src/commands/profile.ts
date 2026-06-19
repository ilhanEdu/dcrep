/**
 * /profile [user]  — public reputation profile
 * /rep [user]      — alias, ephemeral
 * /myrep           — your own profile, ephemeral
 */

import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { db, getProfile, getRank, resolveContext } from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { profileEmbed } from '../utils/embeds.js';
import type { Command } from './_shared.js';

async function renderProfile(
  interaction: ChatInputCommandInteraction,
  targetUserId: string,
  ephemeral: boolean,
): Promise<void> {
  if (!interaction.guild) return;
  const target = interaction.options.getUser('user') ?? interaction.user;
  // Resolve the server (and ensure both invoker + target have rows).
  const { server } = await resolveContext(db, guildInput(interaction.guild), userInput(interaction.user));
  await resolveContext(db, guildInput(interaction.guild), userInput(target));

  const profile = await getProfile(db, server.id, targetUserId);
  if (!profile) {
    await interaction.reply({ content: 'No reputation data yet.', ephemeral: true });
    return;
  }
  if (profile.optedOut && targetUserId !== interaction.user.id) {
    await interaction.reply({ content: 'This member has opted out of public reputation.', ephemeral: true });
    return;
  }
  const rank = await getRank(db, profile.serverMemberId);
  await interaction.reply({ embeds: [profileEmbed(profile, rank ?? undefined)], ephemeral });
}

export const profileCommand: Command = {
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
