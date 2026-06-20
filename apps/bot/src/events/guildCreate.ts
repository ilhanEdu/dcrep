/**
 * Event: guildCreate (§6.5) — dcRep was added to a server. Ensure the server
 * row exists and kick off a best-effort 30-day history backfill.
 */

import type { Client, Guild } from 'discord.js';
import { db, resolveServer } from '@dcrep/db';
import { guildInput } from '../lib/discord-map.js';
import { runBackfill } from '../workers/backfill.js';

export function onGuildCreate(client: Client) {
  return async (guild: Guild): Promise<void> => {
    try {
      await resolveServer(db, guildInput(guild));
      console.log(`[guild] joined ${guild.name} (${guild.id}) — starting backfill`);
      const result = await runBackfill(client, guild);
      console.log(`[guild] backfill complete for ${guild.id}:`, result);
    } catch (err) {
      console.error(`[guild] backfill failed for ${guild.id}:`, err);
    }
  };
}
