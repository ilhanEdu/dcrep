/**
 * /modflag <user> <type> — let any member report suspected gaming for mod review.
 */

import { SlashCommandBuilder } from 'discord.js';
import {
  antiGamingFlags,
  db,
  memberReportGuard,
  MEMBER_REPORT_WINDOW_MIN,
  resolveContext,
} from '@dcrep/db';
import type { FlagType } from '@dcrep/shared';
import { guildInput, userInput } from '../lib/discord-map.js';
import { contextFor, type Command } from './_shared.js';

const REPORTABLE: { name: string; value: FlagType }[] = [
  { name: 'Reaction trading', value: 'reaction_trading' },
  { name: 'Endorsement ring', value: 'endorsement_ring' },
  { name: 'Spam / burst', value: 'spam_burst' },
  { name: 'Duplicate content', value: 'content_duplication' },
  { name: 'Fake helpful replies', value: 'fake_helpful' },
];

export const modflagCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('modflag')
    .setDescription('Report a member for suspected reputation gaming')
    .addUserOption((o) => o.setName('user').setDescription('Member to report').setRequired(true))
    .addStringOption((o) =>
      o
        .setName('type')
        .setDescription('What kind of gaming?')
        .setRequired(true)
        .addChoices(...REPORTABLE),
    ),
  async execute(interaction) {
    if (!interaction.guild) { await interaction.editReply({ content: 'Use this in a server.' }); return; }
    const reporter = await contextFor(interaction);
    if (!reporter) { await interaction.editReply({ content: 'Use this in a server.' }); return; }

    const targetUser = interaction.options.getUser('user', true);
    const target = await resolveContext(db, guildInput(interaction.guild), userInput(targetUser));
    const flagType = interaction.options.getString('type', true) as FlagType;

    if (target.serverMember.id === reporter.serverMember.id) {
      await interaction.editReply({ content: "You can't report yourself." });
      return;
    }

    // Keep the mod queue clean: no duplicate pending reports, and a per-reporter cap.
    const guard = await memberReportGuard(db, reporter.serverMember.id, target.serverMember.id);
    if (guard === 'duplicate') {
      await interaction.editReply({
        content: `You already have a pending report about **${targetUser.username}** — the moderators will review it.`,
      });
      return;
    }
    if (guard === 'rate_limited') {
      await interaction.editReply({
        content: `You've filed several reports recently. Please wait a few minutes (up to ${MEMBER_REPORT_WINDOW_MIN}) before reporting again.`,
      });
      return;
    }

    await db.insert(antiGamingFlags).values({
      serverId: reporter.server.id,
      flagType,
      involvedMemberIds: [target.serverMember.id],
      evidence: { reportedBy: reporter.serverMember.id, source: 'member_report' },
      status: 'pending',
    });

    await interaction.editReply({
      content: `🚩 Thanks — your report about **${targetUser.username}** was sent to the moderators for review.`,
    });
  },
};
