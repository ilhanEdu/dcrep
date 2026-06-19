/**
 * Resolve / upsert the server → member → server_member chain. Called on every
 * inbound Discord event so scoring always has a row to attach to.
 */

import { and, eq } from 'drizzle-orm';
import type { Database } from '../client';
import { members, serverMembers, servers } from '../schema/index';
import type { Member, Server, ServerMember } from '../schema/index';

export interface GuildInput {
  discordGuildId: string;
  name: string;
  icon?: string | null;
  ownerDiscordId: string;
}

export interface UserInput {
  discordUserId: string;
  username: string;
  avatar?: string | null;
  accountCreatedAt?: Date | null;
}

export async function resolveServer(db: Database, guild: GuildInput): Promise<Server> {
  const [row] = await db
    .insert(servers)
    .values({
      discordGuildId: guild.discordGuildId,
      name: guild.name,
      icon: guild.icon ?? null,
      ownerDiscordId: guild.ownerDiscordId,
    })
    .onConflictDoUpdate({
      target: servers.discordGuildId,
      set: { name: guild.name, icon: guild.icon ?? null },
    })
    .returning();
  return row!;
}

export async function resolveMember(db: Database, user: UserInput): Promise<Member> {
  const [row] = await db
    .insert(members)
    .values({
      discordUserId: user.discordUserId,
      username: user.username,
      avatar: user.avatar ?? null,
      accountCreatedAt: user.accountCreatedAt ?? null,
    })
    .onConflictDoUpdate({
      target: members.discordUserId,
      set: { username: user.username, avatar: user.avatar ?? null },
    })
    .returning();
  return row!;
}

export async function resolveServerMember(
  db: Database,
  serverId: string,
  memberId: string,
): Promise<ServerMember> {
  const existing = await db
    .select()
    .from(serverMembers)
    .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.memberId, memberId)))
    .limit(1);
  if (existing[0]) return existing[0];

  const [row] = await db
    .insert(serverMembers)
    .values({ serverId, memberId })
    .onConflictDoNothing()
    .returning();
  if (row) return row;

  // Lost the race — re-read.
  const [again] = await db
    .select()
    .from(serverMembers)
    .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.memberId, memberId)))
    .limit(1);
  return again!;
}

export interface MemberContext {
  server: Server;
  member: Member;
  serverMember: ServerMember;
}

/** One call to get the full chain for an event. */
export async function resolveContext(
  db: Database,
  guild: GuildInput,
  user: UserInput,
): Promise<MemberContext> {
  const server = await resolveServer(db, guild);
  const member = await resolveMember(db, user);
  const serverMember = await resolveServerMember(db, server.id, member.id);
  return { server, member, serverMember };
}

/** Mark a member active "now" (touches lastActive). */
export async function touchActivity(db: Database, serverMemberId: string): Promise<void> {
  await db
    .update(serverMembers)
    .set({ lastActive: new Date() })
    .where(eq(serverMembers.id, serverMemberId));
}
