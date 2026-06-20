/**
 * Event: guildBanAdd (§16 #3) — when a member is banned, retroactively void
 * every endorsement they handed out, then recompute the affected targets.
 */

import { and, eq } from 'drizzle-orm';
import type { GuildBan } from 'discord.js';
import { db, members, serverMembers, servers, voidEndorsementsByEndorser } from '@dcrep/db';
import { queueRecompute } from '../services/score-service.js';

export async function onGuildBanAdd(ban: GuildBan): Promise<void> {
  const [server] = await db
    .select({ id: servers.id })
    .from(servers)
    .where(eq(servers.discordGuildId, ban.guild.id))
    .limit(1);
  if (!server) return;

  const [sm] = await db
    .select({ id: serverMembers.id })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(and(eq(serverMembers.serverId, server.id), eq(members.discordUserId, ban.user.id)))
    .limit(1);
  if (!sm) return;

  const affected = await voidEndorsementsByEndorser(db, sm.id);
  for (const id of affected) queueRecompute(id);
  console.log(`[ban] voided endorsements from ${ban.user.id}; recomputing ${affected.length} target(s)`);
}
