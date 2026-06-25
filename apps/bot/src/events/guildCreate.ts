/**
 * Event: guildCreate — dcRep was added to a server. Register the server row so
 * it appears in the admin/setup flow. The 30-day history backfill runs *after*
 * the admin completes setup (see runBackfillPoll), not here — scoring is paused
 * until setup is done (§16 #11).
 */

import type { Guild } from 'discord.js';
import { db, resolveServer } from '@dcrep/db';
import { guildInput } from '../lib/discord-map.js';

export async function onGuildCreate(guild: Guild): Promise<void> {
  try {
    await resolveServer(db, guildInput(guild));
    console.log(`[guild] joined ${guild.name} (${guild.id}) — awaiting setup`);
  } catch (err) {
    console.error(`[guild] register failed for ${guild.id}:`, err);
  }
}
