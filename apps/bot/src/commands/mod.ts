/**
 * /mod endorse <user>            — mod "High Value" endorsement (+50)
 * /mod penalty <user> <amount> <reason> — manual penalty
 * /mod review                    — list pending anti-gaming flags
 *
 * All actions are permission-gated (Manage Messages) and written to the
 * immutable audit log.
 */

import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { and, desc, eq } from 'drizzle-orm';
import { VALIDATION } from '@dcrep/scoring';
import {
  antiGamingFlags,
  auditLogs,
  createNotification,
  db,
  penalties,
  recordEndorsement,
  resolveContext,
} from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { contextFor, isMod, type Command } from './_shared.js';
import { queueRecompute } from '../services/score-service.js';
import { checkModEndorseAbuse } from '../services/anti-gaming-service.js';

export const modCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Moderator tools')
    .addSubcommand((s) =>
      s
        .setName('endorse')
        .setDescription('Give a member a High Value endorsement (+50)')
        .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Why?')),
    )
    .addSubcommand((s) =>
      s
        .setName('penalty')
        .setDescription('Apply a manual penalty')
        .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('Points to deduct').setRequired(true).setMinValue(1).setMaxValue(500))
        .addStringOption((o) => o.setName('reason').setDescription('Reason').setRequired(true)),
    )
    .addSubcommand((s) => s.setName('review').setDescription('List pending anti-gaming flags')),
  async execute(interaction) {
    if (!interaction.guild) return;
    if (!isMod(interaction)) {
      await interaction.reply({ content: '🚫 Moderator permission required.', ephemeral: true });
      return;
    }
    const actor = await contextFor(interaction);
    if (!actor) return;
    const sub = interaction.options.getSubcommand();

    if (sub === 'endorse') {
      const targetUser = interaction.options.getUser('user', true);
      // §11 — mods can't self-endorse (always blocked, even for High Value).
      if (targetUser.id === interaction.user.id) {
        await interaction.reply({ content: '🚫 You can’t endorse yourself.', ephemeral: true });
        return;
      }
      const target = await resolveContext(db, guildInput(interaction.guild), userInput(targetUser));
      await recordEndorsement(db, {
        endorserServerMemberId: actor.serverMember.id,
        targetServerMemberId: target.serverMember.id,
        type: 'mod_high_value',
        weight: VALIDATION.modHighValueBonus,
        reason: interaction.options.getString('reason') ?? undefined,
      });
      await db.insert(auditLogs).values({
        serverId: actor.server.id,
        actorServerMemberId: actor.serverMember.id,
        action: 'mod_endorse',
        targetId: target.serverMember.id,
        details: { reason: interaction.options.getString('reason') },
      });
      queueRecompute(target.serverMember.id);
      await createNotification(db, {
        serverMemberId: target.serverMember.id,
        type: 'endorsement',
        title: 'You received a High Value endorsement',
        body: interaction.options.getString('reason') ?? undefined,
        data: { from: actor.serverMember.id, type: 'mod_high_value' },
      }).catch(() => {});
      await interaction.reply({ content: `✅ High Value endorsement given to **${targetUser.username}**.`, ephemeral: true });
      // §11 — flag a mod repeatedly endorsing the same target.
      await checkModEndorseAbuse(actor.server.id, actor.serverMember.id);
      return;
    }

    if (sub === 'penalty') {
      const targetUser = interaction.options.getUser('user', true);
      const amount = interaction.options.getInteger('amount', true);
      const reason = interaction.options.getString('reason', true);
      const target = await resolveContext(db, guildInput(interaction.guild), userInput(targetUser));
      await db.insert(penalties).values({
        serverMemberId: target.serverMember.id,
        type: 'mod_manual',
        amount,
        reason,
        appliedBy: actor.serverMember.id,
        isAutomatic: false,
        isReversible: true,
      });
      await db.insert(auditLogs).values({
        serverId: actor.server.id,
        actorServerMemberId: actor.serverMember.id,
        action: 'manual_penalty',
        targetId: target.serverMember.id,
        details: { amount, reason },
      });
      queueRecompute(target.serverMember.id);
      await createNotification(db, {
        serverMemberId: target.serverMember.id,
        type: 'penalty',
        title: `A −${amount} penalty was applied`,
        body: reason,
        data: { amount, by: actor.serverMember.id },
      }).catch(() => {});
      await interaction.reply({ content: `⚖️ Applied a **−${amount}** penalty to **${targetUser.username}**.`, ephemeral: true });
      return;
    }

    // review
    const flags = await db
      .select()
      .from(antiGamingFlags)
      .where(and(eq(antiGamingFlags.serverId, actor.server.id), eq(antiGamingFlags.status, 'pending')))
      .orderBy(desc(antiGamingFlags.createdAt))
      .limit(10);
    const embed = new EmbedBuilder()
      .setColor(0xe0913a)
      .setTitle('🚩 Pending anti-gaming flags')
      .setDescription(
        flags.length === 0
          ? '✅ No pending flags. The queue is clear.'
          : flags
              .map((f) => `• **${f.flagType}** — ${(f.involvedMemberIds as string[]).length} member(s) — \`${f.id.slice(0, 8)}\``)
              .join('\n'),
      )
      .setFooter({ text: 'Review and resolve flags in the web dashboard.' });
    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
