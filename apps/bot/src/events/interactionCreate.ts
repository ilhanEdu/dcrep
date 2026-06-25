/**
 * Event: interactionCreate — route slash commands, and show a one-time
 * onboarding tip on a member's first dcRep command (§6.4).
 */

import { EmbedBuilder, type ChatInputCommandInteraction, type Interaction } from 'discord.js';
import { db, getOnboardedServers, markOnboarded } from '@dcrep/db';
import { commandMap } from '../commands/index.js';

export async function onInteractionCreate(interaction: Interaction): Promise<void> {
  if (!interaction.isChatInputCommand()) return;
  const command = commandMap.get(interaction.commandName);
  if (!command) return;

  // Acknowledge immediately (within Discord's 3s window) before any DB work,
  // so a cold/slow query can't cause "The application did not respond".
  try {
    await interaction.deferReply({ ephemeral: command.ephemeral ?? true });
  } catch (err) {
    console.error(`[cmd] /${interaction.commandName} defer failed:`, err);
    return;
  }

  try {
    await command.execute(interaction);
  } catch (err) {
    console.error(`[cmd] /${interaction.commandName} failed:`, err);
    await interaction
      .editReply({ content: '⚠️ Something went wrong running that command.' })
      .catch(() => {});
  }

  await maybeOnboard(interaction).catch(() => {});
}

async function maybeOnboard(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guildId) return;
  const onboarded = await getOnboardedServers(db, interaction.user.id);
  if (onboarded.includes(interaction.guildId)) return;

  await markOnboarded(db, interaction.user.id, interaction.guildId);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.app';
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('👋 Welcome to dcRep')
    .setDescription(
      [
        'This server uses **dcRep** — reputation that rewards the *quality* of what you contribute, not how much you post.',
        '',
        '• Post substance, help others, and spark discussion to earn reputation.',
        '• Climb seven tiers; roles are assigned automatically.',
        `• See your full profile, history, and the leaderboard on the web: ${appUrl}`,
      ].join('\n'),
    )
    .setFooter({ text: 'You only see this once. Use /profile anytime.' });

  if (interaction.replied || interaction.deferred) {
    await interaction.followUp({ embeds: [embed], ephemeral: true }).catch(() => {});
  } else {
    await interaction.reply({ embeds: [embed], ephemeral: true }).catch(() => {});
  }
}
