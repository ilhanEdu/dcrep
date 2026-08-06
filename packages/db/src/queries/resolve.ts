/**
 * Resolve / upsert the server → member → server_member chain. Called on every
 * inbound Discord event so scoring always has a row to attach to.
 */

import { and, eq, sql } from 'drizzle-orm';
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

/**
 * Read before write.
 *
 * These two run on *every* inbound Discord event. An unconditional
 * `ON CONFLICT DO UPDATE` made every message in a guild write the same
 * `servers` row — every sender serializing on one row lock, and one dead tuple
 * per message for autovacuum to chase. The row's mutable fields (name, icon,
 * username, avatar) change approximately never, so the common path is now a
 * plain indexed read and the write happens only when something actually
 * differs. Behaviour is unchanged; the write volume is not.
 */
export async function resolveServer(db: Database, guild: GuildInput): Promise<Server> {
  const [existing] = await db
    .select()
    .from(servers)
    .where(eq(servers.discordGuildId, guild.discordGuildId))
    .limit(1);

  const icon = guild.icon ?? null;
  if (existing) {
    if (existing.name === guild.name && existing.icon === icon) return existing;
    const [updated] = await db
      .update(servers)
      .set({ name: guild.name, icon })
      .where(eq(servers.id, existing.id))
      .returning();
    return updated ?? existing;
  }

  const [row] = await db
    .insert(servers)
    .values({
      discordGuildId: guild.discordGuildId,
      name: guild.name,
      icon,
      ownerDiscordId: guild.ownerDiscordId,
    })
    .onConflictDoUpdate({
      target: servers.discordGuildId,
      set: { name: guild.name, icon },
    })
    .returning();
  return row!;
}

export async function resolveMember(db: Database, user: UserInput): Promise<Member> {
  const [existing] = await db
    .select()
    .from(members)
    .where(eq(members.discordUserId, user.discordUserId))
    .limit(1);

  const avatar = user.avatar ?? null;
  if (existing) {
    if (existing.username === user.username && existing.avatar === avatar) return existing;
    const [updated] = await db
      .update(members)
      .set({ username: user.username, avatar })
      .where(eq(members.id, existing.id))
      .returning();
    return updated ?? existing;
  }

  const [row] = await db
    .insert(members)
    .values({
      discordUserId: user.discordUserId,
      username: user.username,
      avatar,
      accountCreatedAt: user.accountCreatedAt ?? null,
    })
    .onConflictDoUpdate({
      target: members.discordUserId,
      set: { username: user.username, avatar },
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

/** Look up a server_member row by its primary key. */
export async function getServerMemberById(
  db: Database,
  serverMemberId: string,
): Promise<ServerMember | undefined> {
  const [row] = await db
    .select()
    .from(serverMembers)
    .where(eq(serverMembers.id, serverMemberId))
    .limit(1);
  return row;
}

/** Mark a member active "now" (touches lastActive). */
export async function touchActivity(db: Database, serverMemberId: string): Promise<void> {
  await db
    .update(serverMembers)
    .set({ lastActive: new Date() })
    .where(eq(serverMembers.id, serverMemberId));
}

/**
 * Re-derive `last_active` from each member's most recent contribution.
 *
 * Called once after a history backfill. Every row the replay touches is created
 * with `last_active` defaulting to now, and the replay itself used to stamp
 * `now` per message — so a server whose members last spoke months ago finished
 * onboarding with everyone marked active today, and inactivity decay had
 * nothing to bite on precisely when a new admin is judging whether the numbers
 * look real.
 *
 * Only ever moves the value *backwards*, to the truth. Members with no
 * contributions are left alone, and a member who genuinely just posted already
 * has a contribution at that timestamp, so their value does not move.
 */
export async function syncLastActiveFromContributions(
  db: Database,
  serverId: string,
): Promise<number> {
  const rows = await db.execute(sql`
    update server_members sm
       set last_active = latest.max_at
      from (
            select c.server_member_id, max(c.scored_at) as max_at
              from contributions c
             where c.voided = false
          group by c.server_member_id
           ) as latest
     where sm.id = latest.server_member_id
       and sm.server_id = ${serverId}
       and latest.max_at < sm.last_active
  `);
  return rows.count ?? 0;
}
