/**
 * /admin status — server health snapshot
 * /admin config — link to the web config dashboard
 */

import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { and, count, eq } from 'drizzle-orm';
import { contributions, db, serverMembers } from '@dcrep/db';
import { contextFor, isAdmin, type Command } from './_shared.js';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export const adminCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('admin')
    .setDescription('Server admin tools')
    // Hide from non-admins in the Discord UI (isAdmin still enforces at runtime).
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName('status').setDescription('Server reputation health'))
    .addSubcommand((s) => s.setName('config').setDescription('Open the configuration dashboard')),
  async execute(interaction) {
    if (!interaction.guild) { await interaction.editReply({ content: 'Use this in a server.' }); return; }
    if (!isAdmin(interaction)) {
      await interaction.editReply({ content: '🚫 Manage Server permission required.' });
      return;
    }
    const ctx = await contextFor(interaction);
    if (!ctx) { await interaction.editReply({ content: 'Use this in a server.' }); return; }
    const sub = interaction.options.getSubcommand();

    if (sub === 'config') {
      await interaction.editReply({
        content: `⚙️ Configure dcRep for **${interaction.guild.name}**:\n${APP_URL}/dashboard/${ctx.server.id}/admin/config`,
      });
      return;
    }

    const [memberCount] = await db
      .select({ n: count() })
      .from(serverMembers)
      .where(eq(serverMembers.serverId, ctx.server.id));
    const [contribCount] = await db
      .select({ n: count() })
      .from(contributions)
      .innerJoin(serverMembers, eq(contributions.serverMemberId, serverMembers.id))
      .where(and(eq(serverMembers.serverId, ctx.server.id), eq(contributions.voided, false)));

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`dcRep · ${interaction.guild.name}`)
      .addFields(
        { name: 'Tracked members', value: String(memberCount?.n ?? 0), inline: true },
        { name: 'Scored contributions', value: String(contribCount?.n ?? 0), inline: true },
        { name: 'Plan', value: ctx.server.plan, inline: true },
      )
      .setFooter({ text: ctx.server.setupComplete ? 'Setup complete' : 'Setup incomplete — run the setup wizard' });
    await interaction.editReply({ embeds: [embed] });
  },
};
