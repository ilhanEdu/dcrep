/**
 * /endorse <user> [reason] — peer endorsement.
 *
 * Blocks self-endorsement, respects the per-endorser daily cap (5/24h), and
 * weights the endorsement by the endorser's tier (Observer endorsements = 0).
 */

import { SlashCommandBuilder } from 'discord.js';
import { VALIDATION } from '@dcrep/scoring';
import {
  createNotification,
  db,
  recordPeerEndorsementWithinCap,
  resolveContext,
} from '@dcrep/db';
import { guildInput, userInput } from '../lib/discord-map.js';
import { contextFor, type Command } from './_shared.js';
import { queueRecompute } from '../services/score-service.js';
import {
  checkEndorsementIntegrity,
  endorserOnRingCooldown,
  screenEndorser,
} from '../services/anti-gaming-service.js';

export const endorseCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('endorse')
    .setDescription('Endorse a member for a valuable contribution')
    .addUserOption((o) => o.setName('user').setDescription('Member to endorse').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why?').setRequired(false)),
  async execute(interaction) {
    if (!interaction.guild) { await interaction.editReply({ content: 'Use this in a server.' }); return; }
    const endorser = await contextFor(interaction);
    if (!endorser) { await interaction.editReply({ content: 'Use this in a server.' }); return; }

    const targetUser = interaction.options.getUser('user', true);
    if (targetUser.id === interaction.user.id) {
      await interaction.editReply({ content: '🚫 You can’t endorse yourself.' });
      return;
    }
    if (targetUser.bot) {
      await interaction.editReply({ content: 'Bots can’t be endorsed.' });
      return;
    }

    const target = await resolveContext(db, guildInput(interaction.guild), userInput(targetUser));

    // §privacy — an opted-out member is not part of the reputation system, so
    // there is nothing to endorse and no notification to send.
    if (target.serverMember.optedOut) {
      await interaction.editReply({
        content: 'That member has opted out of dcRep, so they can’t be endorsed.',
      });
      return;
    }

    // §11 — members implicated in a recent endorsement ring are on cooldown.
    if (await endorserOnRingCooldown(endorser.server.id, endorser.serverMember.id)) {
      await interaction.editReply({
        content: '🚫 Your endorsements are temporarily on cooldown pending review of suspected endorsement-ring activity.',
      });
      return;
    }

    // §11 — sybil screen: new / zero-contribution endorsers are down-weighted.
    const sybilFlagged = await screenEndorser(
      endorser.serverMember.id,
      endorser.member.accountCreatedAt,
    );

    const weight = VALIDATION.endorsementWeightByTier[endorser.serverMember.tier] ?? 0;

    // The rolling cap is counted and enforced inside one transaction. Reading
    // the count here and inserting afterwards let two concurrent /endorse
    // invocations both observe the same "not yet at the cap" and both write —
    // and this cap is the only bound on how much reputation one account can
    // hand out in a day.
    const remaining = await recordPeerEndorsementWithinCap(
      db,
      {
        endorserServerMemberId: endorser.serverMember.id,
        targetServerMemberId: target.serverMember.id,
        weight,
        reason: interaction.options.getString('reason') ?? undefined,
        sybilFlagged,
      },
      VALIDATION.endorsementCapPerMember,
      VALIDATION.endorsementCapWindowHours,
    );
    if (remaining === null) {
      await interaction.editReply({
        content: `You’ve used all ${VALIDATION.endorsementCapPerMember} endorsements for today. They refresh on a rolling 24h window.`,
      });
      return;
    }
    queueRecompute(target.serverMember.id);

    await createNotification(db, {
      serverMemberId: target.serverMember.id,
      type: 'endorsement',
      title: `${endorser.member.username} endorsed you`,
      body: interaction.options.getString('reason') ?? undefined,
      data: { from: endorser.serverMember.id, type: 'peer' },
    }).catch(() => {});

    await interaction.editReply({
      content: `✅ You endorsed **${targetUser.username}**. ${remaining} left today.${weight === 0 ? ' (Your endorsement carries no weight yet — build your own reputation first.)' : ''}`,
    });

    // §11 — scan for endorsement rings / sybil clusters after the fact.
    await checkEndorsementIntegrity(endorser.server.id, target.serverMember.id);
  },
};
