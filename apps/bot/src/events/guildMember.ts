/**
 * Events: guildMemberAdd / guildMemberRemove (§4.7).
 *
 * Add  — ensure a server_member row exists so tracking starts immediately.
 * Remove — mark the member inactive (data retention handles eventual cleanup).
 */

import { and, eq } from 'drizzle-orm';
import type { GuildMember, PartialGuildMember } from 'discord.js';
import { db, members, resolveContext, serverMembers, servers } from '@dcrep/db';
import { guildInput, memberUserInput } from '../lib/discord-map.js';

export async function onGuildMemberAdd(member: GuildMember): Promise<void> {
  if (member.user.bot) return;
  await resolveContext(db, guildInput(member.guild), memberUserInput(member));
}

export async function onGuildMemberRemove(
  member: GuildMember | PartialGuildMember,
): Promise<void> {
  if (member.user?.bot) return;
  // Find server + member, mark the server_member as left (vacation-like freeze).
  const [server] = await db
    .select({ id: servers.id })
    .from(servers)
    .where(eq(servers.discordGuildId, member.guild.id))
    .limit(1);
  if (!server) return;
  const [m] = await db
    .select({ id: members.id })
    .from(members)
    .where(eq(members.discordUserId, member.id))
    .limit(1);
  if (!m) return;

  await db
    .update(serverMembers)
    .set({ lastActive: new Date() })
    .where(and(eq(serverMembers.serverId, server.id), eq(serverMembers.memberId, m.id)));
  // NOTE: retention/anonymization is enforced by the cleanup worker (§7.4).
}
