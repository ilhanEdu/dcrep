/**
 * /endorse <user> [reason] — peer endorsement.
 *
 * Blocks self-endorsement, respects the per-endorser daily cap (5/24h), and
 * weights the endorsement by the endorser's tier (Observer endorsements = 0).
 */

import { SlashCommandBuilder } from 'discord.js';
import { and, eq, gte } from 'drizzle-orm';
import { VALIDATION } from '@dcrep/scoring';
import { db, endorsements, recordEndorsement, resolveContext } from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { contextFor, type Command } from './_shared.js';
import { queueRecompute } from '../services/score-service.js';

export const endorseCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('endorse')
    .setDescription('Endorse a member for a valuable contribution')
    .addUserOption((o) => o.setName('user').setDescription('Member to endorse').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why?').setRequired(false)),
  async execute(interaction) {
    if (!interaction.guild) return;
    const endorser = await contextFor(interaction);
    if (!endorser) return;

    const targetUser = interaction.options.getUser('user', true);
    if (targetUser.id === interaction.user.id) {
      await interaction.reply({ content: '🚫 You can’t endorse yourself.', ephemeral: true });
      return;
    }
    if (targetUser.bot) {
      await interaction.reply({ content: 'Bots can’t be endorsed.', ephemeral: true });
      return;
    }

    const target = await resolveContext(db, guildInput(interaction.guild), userInput(targetUser));

    // Enforce the per-endorser daily cap.
    const since = new Date(Date.now() - VALIDATION.endorsementCapWindowHours * 3_600_000);
    const recent = await db
      .select({ id: endorsements.id })
      .from(endorsements)
      .where(
        and(
          eq(endorsements.endorserServerMemberId, endorser.serverMember.id),
          eq(endorsements.type, 'peer'),
          gte(endorsements.createdAt, since),
        ),
      );
    if (recent.length >= VALIDATION.endorsementCapPerMember) {
      await interaction.reply({
        content: `You’ve used all ${VALIDATION.endorsementCapPerMember} endorsements for today. They refresh on a rolling 24h window.`,
        ephemeral: true,
      });
      return;
    }

    const weight = VALIDATION.endorsementWeightByTier[endorser.serverMember.tier] ?? 0;
    await recordEndorsement(db, {
      endorserServerMemberId: endorser.serverMember.id,
      targetServerMemberId: target.serverMember.id,
      type: 'peer',
      weight,
      reason: interaction.options.getString('reason') ?? undefined,
    });
    queueRecompute(target.serverMember.id);

    await interaction.reply({
      content: `✅ You endorsed **${targetUser.username}**.${weight === 0 ? ' (Your endorsement carries no weight yet — build your own reputation first.)' : ''}`,
      ephemeral: true,
    });
  },
};
