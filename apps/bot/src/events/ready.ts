import type { Client, Guild } from 'discord.js';
import { db, resolveServer, setServerWaitlistApproved, trackFunnelEvent } from '@dcrep/db';
import { guildInput } from '../lib/discord-map.js';
import { replayRecomputeBacklog } from '../services/score-service.js';
import { autoApproveMaxMembers, isServerApproved, waitlistMode } from '../lib/waitlist.js';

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

/** Small servers skip the waitlist (mirrors guildCreate) — applied on startup
 * too so guilds that installed while the bot was down aren't left dormant. */
export async function maybeAutoApprove(
  guild: Guild,
  server: { id: string; discordGuildId: string; config?: unknown },
): Promise<boolean> {
  if (!waitlistMode() || isServerApproved(server)) return false;
  const cap = autoApproveMaxMembers();
  if (cap <= 0 || (guild.memberCount ?? Infinity) > cap) return false;
  await setServerWaitlistApproved(db, server.id, true);
  void trackFunnelEvent(db, 'server_approved', server.id, { auto: true, cap });
  console.log(`[guild] auto-approved ${guild.name} (${guild.id}) — ${guild.memberCount} members ≤ ${cap}`);
  return true;
}

async function syncGuilds(client: Client<true>): Promise<void> {
  for (const guild of client.guilds.cache.values()) {
    try {
      const server = await resolveServer(db, guildInput(guild));
      await maybeAutoApprove(guild, server);
      console.log(`[bot] registered guild ${guild.name} (${guild.id})`);
    } catch (err) {
      console.error(`[bot] failed to register guild ${guild.id}:`, err);
    }
  }
}
