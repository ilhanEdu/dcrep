/**
 * Leaderboard + profile read queries (used by bot commands and the web app).
 */

import { and, desc, eq, gte, sql } from 'drizzle-orm';
import type { Tier } from '@dcrep/shared';
import type { Database } from '../client';
import {
  archetypes,
  badges,
  endorsements,
  members,
  scoreHistory,
  serverMembers,
} from '../schema/index';

export type LeaderboardType =
  | 'top'
  | 'helpers'
  | 'researchers'
  | 'most_endorsed'
  | 'rising'
  | 'legends';

export interface LeaderboardRow {
  serverMemberId: string;
  discordUserId: string;
  username: string;
  avatar: string | null;
  score: number;
  tier: Tier;
  rank: number;
}

/** Top reputation leaderboard (opt-out excluded). */
export async function getLeaderboard(
  db: Database,
  serverId: string,
  type: LeaderboardType = 'top',
  limit = 10,
): Promise<LeaderboardRow[]> {
  if (type === 'most_endorsed') {
    const rows = await db
      .select({
        serverMemberId: serverMembers.id,
        discordUserId: members.discordUserId,
        username: members.username,
        avatar: members.avatar,
        score: serverMembers.score,
        tier: serverMembers.tier,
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
      .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.optedOut, false)))
      .groupBy(serverMembers.id, members.discordUserId, members.username, members.avatar)
      .orderBy(desc(sql`endorsements`))
      .limit(limit);
    return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
  }

  const rows = await db
    .select({
      serverMemberId: serverMembers.id,
      discordUserId: members.discordUserId,
      username: members.username,
      avatar: members.avatar,
      score: serverMembers.score,
      tier: serverMembers.tier,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.optedOut, false)))
    .orderBy(desc(serverMembers.score))
    .limit(limit);

  return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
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
