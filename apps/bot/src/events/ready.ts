import type { Client } from 'discord.js';

export function onReady(client: Client<true>): void {
  console.log(`[bot] logged in as ${client.user.tag} — serving ${client.guilds.cache.size} guild(s)`);
}
