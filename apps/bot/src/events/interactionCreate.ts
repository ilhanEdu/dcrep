/**
 * Event: interactionCreate — route slash commands to their handlers.
 */

import type { Interaction } from 'discord.js';
import { commandMap } from '../commands/index.js';

export async function onInteractionCreate(interaction: Interaction): Promise<void> {
  if (!interaction.isChatInputCommand()) return;
  const command = commandMap.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (err) {
    console.error(`[cmd] /${interaction.commandName} failed:`, err);
    const msg = { content: '⚠️ Something went wrong running that command.', ephemeral: true } as const;
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(msg).catch(() => {});
    } else {
      await interaction.reply(msg).catch(() => {});
    }
  }
}
