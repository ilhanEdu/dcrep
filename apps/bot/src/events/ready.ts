import type { Client } from 'discord.js';
import { db, resolveServer } from '@dcrep/db';
import { guildInput } from '../lib/discord-map.js';
import { replayRecomputeBacklog } from '../services/score-service.js';

export function onReady(client: Client<true>): void {
  console.log(`[bot] logged in as ${client.user.tag} — serving ${client.guilds.cache.size} guild(s)`);
  // §4.15 — replay any recomputes that were queued before the last shutdown.
  void replayRecomputeBacklog();
  // Register a server row for every guild the bot is already in. guildCreate
  // only fires when the bot is added *while running*; if it was added while the
  // process was down, this startup sync ensures those guilds still get a row
  // (so they appear in the web app and can be set up).
  void syncGuilds(client);
}

async function syncGuilds(client: Client<true>): Promise<void> {
  for (const guild of client.guilds.cache.values()) {
    try {
      await resolveServer(db, guildInput(guild));
      console.log(`[bot] registered guild ${guild.name} (${guild.id})`);
    } catch (err) {
      console.error(`[bot] failed to register guild ${guild.id}:`, err);
    }
  }
}
