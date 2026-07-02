/**
 * Recognize queries — the admin's headline outcome: who to promote, who to
 * re-engage, who to welcome. Three ranked shortlists per server, all derived
 * from signals we already store.
 */

import { and, count, desc, eq, gte, inArray, lt, notInArray } from 'drizzle-orm';
import type { Tier } from '@dcrep/shared';
import type { Database } from '../client';
import { members, serverMembers } from '../schema/members';
import { endorsements } from '../schema/endorsements';
import { penalties } from '../schema/penalties';

export interface RecognizeRow {
  serverMemberId: string;
  discordUserId: string;
  username: string;
  avatar: string | null;
  score: number;
  tier: Tier;
  lastActive: Date;
  /** Context metric — meaning depends on the list (endorsements, idle days, tracked days). */
  metric: number;
}

const DAY_MS = 86_400_000;

/** Tiers at/above `trusted` — the pool mod candidates are drawn from. */
const TRUSTED_PLUS: Tier[] = ['trusted', 'veteran', 'expert', 'legend'];
/** Tiers at/above `regular` — members worth re-engaging when they go quiet. */
const REGULAR_PLUS: Tier[] = ['regular', 'trusted', 'veteran', 'expert', 'legend'];

/**
 * Mod candidates: trusted+ members who are active, not already mods, carry no
 * unreversed penalties, ranked by peer endorsements received (90d) then score.
 */
export async function getModCandidates(
  db: Database,
  serverId: string,
  limit = 10,
): Promise<RecognizeRow[]> {
  const activeSince = new Date(Date.now() - 14 * DAY_MS);
  const endorseSince = new Date(Date.now() - 90 * DAY_MS);

  const penalized = db
    .select({ id: penalties.serverMemberId })
    .from(penalties)
    .where(eq(penalties.reversed, false));

  const rows = await db
    .select({
      serverMemberId: serverMembers.id,
      discordUserId: members.discordUserId,
      username: members.username,
      avatar: members.avatar,
      score: serverMembers.score,
      tier: serverMembers.tier,
      lastActive: serverMembers.lastActive,
      metric: count(endorsements.id),
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .leftJoin(
      endorsements,
      and(
        eq(endorsements.targetServerMemberId, serverMembers.id),
        eq(endorsements.voided, false),
        gte(endorsements.createdAt, endorseSince),
      ),
    )
    .where(
      and(
        eq(serverMembers.serverId, serverId),
        eq(serverMembers.optedOut, false),
        eq(serverMembers.isMod, false),
        eq(serverMembers.isAdmin, false),
        inArray(serverMembers.tier, TRUSTED_PLUS),
        gte(serverMembers.lastActive, activeSince),
        notInArray(serverMembers.id, penalized),
      ),
    )
    .groupBy(
      serverMembers.id,
      members.discordUserId,
      members.username,
      members.avatar,
      serverMembers.score,
      serverMembers.tier,
      serverMembers.lastActive,
    )
    .orderBy(desc(count(endorsements.id)), desc(serverMembers.score))
    .limit(limit);

  return rows.map((r) => ({ ...r, metric: Number(r.metric) }));
}

/**
 * At-risk regulars: established members (regular+) who've gone quiet for 14+
 * days. `metric` = days since last activity.
 */
export async function getAtRiskRegulars(
  db: Database,
  serverId: string,
  limit = 10,
): Promise<RecognizeRow[]> {
  const idleCutoff = new Date(Date.now() - 14 * DAY_MS);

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
    .where(
      and(
        eq(serverMembers.serverId, serverId),
        eq(serverMembers.optedOut, false),
        eq(serverMembers.vacationMode, false),
        inArray(serverMembers.tier, REGULAR_PLUS),
        lt(serverMembers.lastActive, idleCutoff),
      ),
    )
    .orderBy(desc(serverMembers.score))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    metric: Math.floor((Date.now() - r.lastActive.getTime()) / DAY_MS),
  }));
}

/**
 * Rising newcomers: tracked for <30 days and already scoring like a
 * contributor. `metric` = days since tracking started.
 */
export async function getRisingNewcomers(
  db: Database,
  serverId: string,
  limit = 10,
  minScore = 100,
): Promise<RecognizeRow[]> {
  const newSince = new Date(Date.now() - 30 * DAY_MS);

  const rows = await db
    .select({
      serverMemberId: serverMembers.id,
      discordUserId: members.discordUserId,
      username: members.username,
      avatar: members.avatar,
      score: serverMembers.score,
      tier: serverMembers.tier,
      lastActive: serverMembers.lastActive,
      trackingStart: serverMembers.trackingStart,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(
      and(
        eq(serverMembers.serverId, serverId),
        eq(serverMembers.optedOut, false),
        gte(serverMembers.trackingStart, newSince),
        gte(serverMembers.score, minScore),
      ),
    )
    .orderBy(desc(serverMembers.score))
    .limit(limit);

  return rows.map(({ trackingStart, ...r }) => ({
    ...r,
    metric: Math.max(0, Math.floor((Date.now() - trackingStart.getTime()) / DAY_MS)),
  }));
}

/** Convenience: all three Recognize lists in one round of queries. */
export async function getRecognizeLists(db: Database, serverId: string) {
  const [modCandidates, atRisk, rising] = await Promise.all([
    getModCandidates(db, serverId),
    getAtRiskRegulars(db, serverId),
    getRisingNewcomers(db, serverId),
  ]);
  return { modCandidates, atRisk, rising };
}
