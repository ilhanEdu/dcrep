/**
 * /vacation <on|off> — pause decay while away (§decay vacation mode)
 * /opt-out  <on|off> — exclude yourself from public reputation + leaderboards
 */

import { SlashCommandBuilder } from 'discord.js';
import { eq } from 'drizzle-orm';
import { db, serverMembers } from '@dcrep/db';
import { contextFor, type Command } from './_shared.js';

export const vacationCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('vacation')
    .setDescription('Pause reputation decay while you’re away')
    .addBooleanOption((o) => o.setName('enabled').setDescription('Turn vacation mode on/off').setRequired(true)),
  async execute(interaction) {
    const ctx = await contextFor(interaction);
    if (!ctx) { await interaction.editReply({ content: 'Use this in a server.' }); return; }
    const enabled = interaction.options.getBoolean('enabled', true);
    await db.update(serverMembers).set({ vacationMode: enabled }).where(eq(serverMembers.id, ctx.serverMember.id));
    await interaction.editReply({
      content: enabled
        ? '🏖️ Vacation mode **on** — your score won’t decay while you’re away.'
        : '✅ Vacation mode **off** — welcome back!',
    });
  },
};

export const optOutCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('opt-out')
    .setDescription('Opt out of public reputation and leaderboards')
    .addBooleanOption((o) => o.setName('enabled').setDescription('Opt out (true) or back in (false)').setRequired(true)),
  async execute(interaction) {
    const ctx = await contextFor(interaction);
    if (!ctx) { await interaction.editReply({ content: 'Use this in a server.' }); return; }
    const enabled = interaction.options.getBoolean('enabled', true);
    await db.update(serverMembers).set({ optedOut: enabled }).where(eq(serverMembers.id, ctx.serverMember.id));
    await interaction.editReply({
      content: enabled
        ? '🔒 You’ve opted **out** — you won’t appear on leaderboards or public profiles.'
        : '✅ You’ve opted back **in** to dcRep.',
    });
  },
};
