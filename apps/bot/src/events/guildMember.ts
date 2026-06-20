/**
 * Events: guildMemberAdd / guildMemberUpdate / guildMemberRemove (§4.7, B11).
 *
 * Add    — ensure a server_member row exists so tracking starts immediately.
 * Update — re-sync is_mod / is_admin from the member's Discord permissions.
 * Remove — mark the member inactive (data retention handles eventual cleanup).
 */

import { and, eq } from 'drizzle-orm';
import { PermissionFlagsBits, type GuildMember, type PartialGuildMember } from 'discord.js';
import { db, members, resolveContext, serverMembers, servers, setMemberRoleFlags } from '@dcrep/db';
import { guildInput, memberUserInput } from '../lib/discord-map.js';

/** Compute + persist a member's mod/admin flags from their Discord permissions. */
async function syncRoleFlags(member: GuildMember, serverMemberId: string): Promise<void> {
  const perms = member.permissions;
  const isAdmin = perms.has(PermissionFlagsBits.Administrator) || perms.has(PermissionFlagsBits.ManageGuild);
  const isMod = isAdmin || perms.has(PermissionFlagsBits.ManageMessages) || perms.has(PermissionFlagsBits.ModerateMembers);
  await setMemberRoleFlags(db, serverMemberId, { isMod, isAdmin });
}

export async function onGuildMemberAdd(member: GuildMember): Promise<void> {
  if (member.user.bot) return;
  const { serverMember } = await resolveContext(db, guildInput(member.guild), memberUserInput(member));
  await syncRoleFlags(member, serverMember.id).catch(() => {});
}

export async function onGuildMemberUpdate(
  _old: GuildMember | PartialGuildMember,
  member: GuildMember,
): Promise<void> {
  if (member.user.bot) return;
  const { serverMember } = await resolveContext(db, guildInput(member.guild), memberUserInput(member));
  await syncRoleFlags(member, serverMember.id).catch(() => {});
}

export async function onGuildMemberRemove(
  member: GuildMember | PartialGuildMember,
): Promise<void> {
  if (member.user?.bot) return;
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
