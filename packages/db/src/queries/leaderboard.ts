/**
 * Leaderboard + profile read queries (used by bot commands and the web app).
 */

import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import type { Tier } from '@dcrep/shared';
import type { Database } from '../client';
import {
  archetypes,
  badges,
  endorsements,
  members,
  scoreHistory,
  servers,
  serverMembers,
} from '../schema/index';

export type LeaderboardType =
  | 'top'
  | 'helpers'
  | 'researchers'
  | 'most_endorsed'
  | 'rising'
  | 'legends'
  | 'past_pillars';

/** Tiers that count as "high standing" for the Legends / Past Pillars boards. */
const HIGH_TIERS: Tier[] = ['veteran', 'expert', 'legend'];
const INACTIVE_DAYS = 30;

export interface LeaderboardRow {
  serverMemberId: string;
  discordUserId: string;
  username: string;
  avatar: string | null;
  score: number;
  tier: Tier;
  rank: number;
  /** Last activity timestamp — lets the UI mark tier-floored, now-quiet members. */
  lastActive: Date | null;
}

/** Top reputation leaderboard (opt-out excluded). */
export async function getLeaderboard(
  db: Database,
  serverId: string,
  type: LeaderboardType = 'top',
  limit = 10,
): Promise<LeaderboardRow[]> {
  const visible = and(eq(serverMembers.serverId, serverId), eq(serverMembers.optedOut, false));

  // Most Endorsed — rank by count of endorsements received.
  if (type === 'most_endorsed') {
    const rows = await db
      .select({
        serverMemberId: serverMembers.id,
        discordUserId: members.discordUserId,
        username: members.username,
        avatar: members.avatar,
        score: serverMembers.score,
        tier: serverMembers.tier,
        lastActive: serverMembers.lastActive,
        endorsements: sql<number>`count(${endorsements.id})`.as('endorsements'),
      })
      .from(serverMembers)
      .innerJoin(members, eq(serverMembers.memberId, members.id))
      .leftJoin(
        endorsements,
        and(
          eq(endorsements.targetServerMemberId, serverMembers.id),
          eq(endorsements.voided, false),
        ),
      )
      .where(visible)
      .groupBy(serverMembers.id, members.discordUserId, members.username, members.avatar)
      .orderBy(desc(sql`endorsements`))
      .limit(limit);
    return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
  }

  // Helpers / Researchers — filter by computed archetype (primary or secondary).
  if (type === 'helpers' || type === 'researchers') {
    const archetype = type === 'helpers' ? 'helper' : 'researcher';
    const rows = await db
      .select({
        serverMemberId: serverMembers.id,
        discordUserId: members.discordUserId,
        username: members.username,
        avatar: members.avatar,
        score: serverMembers.score,
        tier: serverMembers.tier,
        lastActive: serverMembers.lastActive,
      })
      .from(serverMembers)
      .innerJoin(members, eq(serverMembers.memberId, members.id))
      .innerJoin(archetypes, eq(archetypes.serverMemberId, serverMembers.id))
      .where(
        and(
          visible,
          sql`(${archetypes.primaryArchetype} = ${archetype} OR ${archetypes.secondaryArchetypes} @> ${JSON.stringify([archetype])}::jsonb)`,
        ),
      )
      .orderBy(desc(serverMembers.score))
      .limit(limit);
    return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
  }

  // Rising Stars — largest positive 30-day score gain.
  if (type === 'rising') {
    const oldest = sql<number>`(
      select sh.total_score from score_history sh
      where sh.server_member_id = ${serverMembers.id}
        and sh.date >= current_date - interval '30 days'
      order by sh.date asc limit 1
    )`;
    const rows = await db
      .select({
        serverMemberId: serverMembers.id,
        discordUserId: members.discordUserId,
        username: members.username,
        avatar: members.avatar,
        score: serverMembers.score,
        tier: serverMembers.tier,
        lastActive: serverMembers.lastActive,
        delta: sql<number>`(${serverMembers.score} - coalesce(${oldest}, ${serverMembers.score}))`.as('delta'),
      })
      .from(serverMembers)
      .innerJoin(members, eq(serverMembers.memberId, members.id))
      .where(visible)
      .orderBy(desc(sql`delta`))
      .limit(limit);
    return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
  }

  // Legends — all-time high standing (ever reached a top tier).
  // Past Pillars — former high-standing members now inactive.
  let where = visible;
  if (type === 'legends') {
    where = and(visible, inArray(serverMembers.highestTier, HIGH_TIERS))!;
  } else if (type === 'past_pillars') {
    const cutoff = new Date(Date.now() - INACTIVE_DAYS * 86_400_000);
    where = and(visible, inArray(serverMembers.highestTier, HIGH_TIERS), lt(serverMembers.lastActive, cutoff))!;
  }

  const rows = await db
    .select({
      serverMemberId: serverMembers.id,
      discordUserId: members.discordUserId,
      username: members.username,
      avatar: members.avatar,
      score: serverMembers.score,
      tier: serverMembers.tier,
      lastActive: serverMembers.lastActive,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(where)
    .orderBy(desc(serverMembers.score))
    .limit(limit);

  return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
}

export interface ServerSummary {
  id: string;
  discordGuildId: string;
  name: string;
  icon: string | null;
  leaderboardPublic: boolean;
  setupComplete: boolean;
  /** Server-level config jsonb (holds the waitlist-approval flag, weights, etc.). */
  config: Record<string, unknown>;
}

/** Look up a server by its internal id or Discord guild id. */
export async function getServer(
  db: Database,
  idOrGuildId: string,
): Promise<ServerSummary | null> {
  const isUuid = /^[0-9a-f]{8}-/.test(idOrGuildId);
  const [row] = await db
    .select({
      id: servers.id,
      discordGuildId: servers.discordGuildId,
      name: servers.name,
      icon: servers.icon,
      leaderboardPublic: servers.leaderboardPublic,
      setupComplete: servers.setupComplete,
      config: servers.config,
    })
    .from(servers)
    .where(isUuid ? eq(servers.id, idOrGuildId) : eq(servers.discordGuildId, idOrGuildId))
    .limit(1);
  return (row as ServerSummary | undefined) ?? null;
}

/** A member's rank within their server (1-based), ignoring opted-out members. */
export async function getRank(db: Database, serverMemberId: string): Promise<{ rank: number; of: number } | null> {
  const [me] = await db
    .select({ score: serverMembers.score, serverId: serverMembers.serverId })
    .from(serverMembers)
    .where(eq(serverMembers.id, serverMemberId))
    .limit(1);
  if (!me) return null;

  const aheadRows = await db
    .select({ ahead: sql<number>`count(*)` })
    .from(serverMembers)
    .where(
      and(
        eq(serverMembers.serverId, me.serverId),
        eq(serverMembers.optedOut, false),
        sql`${serverMembers.score} > ${me.score}`,
      ),
    );
  const totalRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(serverMembers)
    .where(and(eq(serverMembers.serverId, me.serverId), eq(serverMembers.optedOut, false)));

  return { rank: Number(aheadRows[0]?.ahead ?? 0) + 1, of: Number(totalRows[0]?.total ?? 0) };
}

export interface MemberProfile {
  serverMemberId: string;
  discordUserId: string;
  username: string;
  avatar: string | null;
  score: number;
  tier: Tier;
  optedOut: boolean;
  vacationMode: boolean;
  primaryArchetype: string | null;
  secondaryArchetypes: unknown;
  badges: string[];
  history: { date: string; total: number; q: number; v: number; i: number; c: number }[];
}

export async function getProfile(
  db: Database,
  serverId: string,
  discordUserId: string,
): Promise<MemberProfile | null> {
  const [row] = await db
    .select({
      serverMemberId: serverMembers.id,
      discordUserId: members.discordUserId,
      username: members.username,
      avatar: members.avatar,
      score: serverMembers.score,
      tier: serverMembers.tier,
      optedOut: serverMembers.optedOut,
      vacationMode: serverMembers.vacationMode,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(and(eq(serverMembers.serverId, serverId), eq(members.discordUserId, discordUserId)))
    .limit(1);
  if (!row) return null;

  const [archetypeRow] = await db
    .select()
    .from(archetypes)
    .where(eq(archetypes.serverMemberId, row.serverMemberId))
    .limit(1);

  const badgeRows = await db
    .select({ badge: badges.badgeType })
    .from(badges)
    .where(eq(badges.serverMemberId, row.serverMemberId));

  const since = sql`current_date - interval '30 days'`;
  const historyRows = await db
    .select({
      date: scoreHistory.date,
      total: scoreHistory.totalScore,
      q: scoreHistory.qScore,
      v: scoreHistory.vScore,
      i: scoreHistory.iScore,
      c: scoreHistory.cScore,
    })
    .from(scoreHistory)
    .where(and(eq(scoreHistory.serverMemberId, row.serverMemberId), gte(scoreHistory.date, since)))
    .orderBy(scoreHistory.date);

  return {
    ...row,
    primaryArchetype: archetypeRow?.primaryArchetype ?? null,
    secondaryArchetypes: archetypeRow?.secondaryArchetypes ?? [],
    badges: badgeRows.map((b) => b.badge),
    history: historyRows,
  };
}
