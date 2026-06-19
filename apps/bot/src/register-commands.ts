/**
 * Register slash commands with Discord.
 *
 *   npm -w @dcrep/bot run register            → global registration (~1h propagation)
 *   DISCORD_DEV_GUILD_ID=... npm ... register  → instant, scoped to one test guild
 */

import { REST, Routes } from 'discord.js';
import { env } from './config.js';
import { commandJSON } from './commands/index.js';

async function main() {
  const rest = new REST({ version: '10' }).setToken(env.DISCORD_BOT_TOKEN);
  const devGuild = process.env.DISCORD_DEV_GUILD_ID;

  if (devGuild) {
    await rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, devGuild), {
      body: commandJSON,
    });
    console.log(`✅ Registered ${commandJSON.length} commands to dev guild ${devGuild} (instant).`);
  } else {
    await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), { body: commandJSON });
    console.log(`✅ Registered ${commandJSON.length} commands globally (may take up to 1h).`);
  }
}

main().catch((err) => {
  console.error('Command registration failed:', err);
  process.exit(1);
});
