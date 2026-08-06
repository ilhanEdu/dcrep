/**
 * /appeal <reason> — appeal your most recent active penalty.
 */

import { SlashCommandBuilder } from 'discord.js';
import { and, desc, eq } from 'drizzle-orm';
import { appeals, db, penalties } from '@dcrep/db';
import { contextFor, type Command } from './_shared.js';

export const appealCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('appeal')
    .setDescription('Appeal your most recent penalty')
    .addStringOption((o) => o.setName('reason').setDescription('Why should it be reversed?').setRequired(true)),
  async execute(interaction) {
    const ctx = await contextFor(interaction);
    if (!ctx) { await interaction.editReply({ content: 'Use this in a server.' }); return; }

    const [penalty] = await db
      .select()
      .from(penalties)
      .where(
        and(
          eq(penalties.serverMemberId, ctx.serverMember.id),
          eq(penalties.reversed, false),
          eq(penalties.isReversible, true),
        ),
      )
      .orderBy(desc(penalties.createdAt))
      .limit(1);

    if (!penalty) {
      await interaction.editReply({ content: 'You have no active, appealable penalties.' });
      return;
    }

    // One open appeal per penalty. `/modflag` guards its queue against repeat
    // reports; this one did not, so a member could re-run the command and fill
    // the moderation queue with identical appeals for the same penalty.
    const [open] = await db
      .select({ id: appeals.id })
      .from(appeals)
      .where(and(eq(appeals.penaltyId, penalty.id), eq(appeals.status, 'open')))
      .limit(1);
    if (open) {
      await interaction.editReply({
        content: `You already have an appeal pending for that **−${penalty.amount}** penalty. A moderator will review it.`,
      });
      return;
    }

    await db.insert(appeals).values({
      penaltyId: penalty.id,
      serverMemberId: ctx.serverMember.id,
      reason: interaction.options.getString('reason', true),
    });
    await interaction.editReply({
      content: `📨 Appeal filed for your **−${penalty.amount}** penalty (${penalty.type}). A moderator will review it.`,
    });
  },
};
