/**
 * Profile read queries that complement `getProfile`/`getRank` in leaderboard.ts:
 * a member's best contributions, recent endorsements received, and the list of
 * dcRep servers they're active in. Used by the web profile + dashboard views.
 */

import { aliasedTable, and, desc, eq, sql } from 'drizzle-orm';
import type { Tier } from '@dcrep/shared';
import type { Database } from '../client';
import { contributions, endorsements, members, reactions, serverMembers, servers } from '../schema/index';

export interface BestContribution {
  messageDiscordId: string;
  channelDiscordId: string;
  type: string;
  qualityScore: number;
  snippet: string;
  reactionCount: number;
  scoredAt: Date;
}

/** A member's top contributions by quality (non-voided). */
export async function getBestContributions(
  db: Database,
  serverMemberId: string,
  limit = 5,
): Promise<BestContribution[]> {
  const rows = await db
    .select({
      messageDiscordId: contributions.messageDiscordId,
      channelDiscordId: contributions.channelDiscordId,
      type: contributions.type,
      qualityScore: contributions.qualityScore,
      content: contributions.content,
      scoredAt: contributions.scoredAt,
      reactionCount: sql<number>`count(${reactions.id})::int`,
    })
    .from(contributions)
    .leftJoin(reactions, eq(reactions.contributionId, contributions.id))
    .where(and(eq(contributions.serverMemberId, serverMemberId), eq(contributions.voided, false)))
    .groupBy(
      contributions.id,
      contributions.messageDiscordId,
      contributions.channelDiscordId,
      contributions.type,
      contributions.qualityScore,
      contributions.content,
      contributions.scoredAt,
    )
    .orderBy(desc(contributions.qualityScore))
    .limit(limit);

  return rows.map((r) => ({
    messageDiscordId: r.messageDiscordId,
    channelDiscordId: r.channelDiscordId,
    type: r.type,
    qualityScore: Math.round(r.qualityScore),
    snippet: (r.content ?? '').slice(0, 180),
    reactionCount: r.reactionCount,
    scoredAt: r.scoredAt,
  }));
}

export interface ReceivedEndorsement {
  from: string;
  fromDiscordUserId: string;
  fromAvatar: string | null;
  type: 'peer' | 'mod_high_value';
  reason: string | null;
  createdAt: Date;
}

/** The most recent endorsements a member has received (non-voided). */
export async function getReceivedEndorsements(
  db: Database,
  serverMemberId: string,
  limit = 5,
): Promise<ReceivedEndorsement[]> {
  const endorser = aliasedTable(serverMembers, 'endorser');
  const endorserMember = aliasedTable(members, 'endorser_member');
  const rows = await db
    .select({
      from: endorserMember.username,
      fromDiscordUserId: endorserMember.discordUserId,
      fromAvatar: endorserMember.avatar,
      type: endorsements.type,
      reason: endorsements.reason,
      createdAt: endorsements.createdAt,
    })
    .from(endorsements)
    .innerJoin(endorser, eq(endorsements.endorserServerMemberId, endorser.id))
    .innerJoin(endorserMember, eq(endorser.memberId, endorserMember.id))
    .where(and(eq(endorsements.targetServerMemberId, serverMemberId), eq(endorsements.voided, false)))
    .orderBy(desc(endorsements.createdAt))
    .limit(limit);
  return rows;
}

export interface MemberServerStanding {
  serverId: string;
  discordGuildId: string;
  name: string;
  icon: string | null;
  score: number;
  tier: Tier;
  optedOut: boolean;
  vacationMode: boolean;
}

/** Every dcRep server a Discord user belongs to (for the profile server list). */
export async function getMemberServers(
  db: Database,
  discordUserId: string,
): Promise<MemberServerStanding[]> {
  const rows = await db
    .select({
      serverId: servers.id,
      discordGuildId: servers.discordGuildId,
      name: servers.name,
      icon: servers.icon,
      score: serverMembers.score,
      tier: serverMembers.tier,
      optedOut: serverMembers.optedOut,
      vacationMode: serverMembers.vacationMode,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .innerJoin(servers, eq(serverMembers.serverId, servers.id))
    .where(eq(members.discordUserId, discordUserId))
    .orderBy(desc(serverMembers.score));
  return rows;
}
