import type { Client } from 'discord.js';
import { replayRecomputeBacklog } from '../services/score-service.js';

export function onReady(client: Client<true>): void {
  console.log(`[bot] logged in as ${client.user.tag} — serving ${client.guilds.cache.size} guild(s)`);
  // §4.15 — replay any recomputes that were queued before the last shutdown.
  void replayRecomputeBacklog();
}
