/**
 * Gather the behavioral signals an archetype assignment needs for a member,
 * from stored contributions / endorsements. Used by the monthly archetype worker.
 */

import { and, eq, gte, sql } from 'drizzle-orm';
import type { ArchetypeSignals } from '@dcrep/scoring';
import type { Database } from '../client';
import { contributions, endorsements, serverMembers } from '../schema/index';

export async function gatherArchetypeSignals(
  db: Database,
  serverMemberId: string,
  now: Date = new Date(),
): Promise<Partial<ArchetypeSignals>> {
  const since = new Date(now.getTime() - 90 * 86_400_000);

  const contribRows = await db
    .select({ type: contributions.type, channelType: contributions.channelType, scoredAt: contributions.scoredAt })
    .from(contributions)
    .where(
      and(
        eq(contributions.serverMemberId, serverMemberId),
        eq(contributions.voided, false),
        gte(contributions.scoredAt, since),
      ),
    );

  const helpAnswers = contribRows.filter((r) => r.type === 'help_answer').length;
  const resourcesShared = contribRows.filter((r) => r.channelType === 'resources').length;
  const showcasePosts = contribRows.filter((r) => r.channelType === 'showcase').length;
  const codeShares = contribRows.filter((r) => r.type === 'code_share').length;
  const activeDays = new Set(contribRows.map((r) => r.scoredAt.toISOString().slice(0, 10))).size;

  const [given] = await db
    .select({ n: sql<number>`count(*)` })
    .from(endorsements)
    .where(and(eq(endorsements.endorserServerMemberId, serverMemberId), eq(endorsements.voided, false)));

  return {
    helpAnswers,
    resourcesShared,
    showcasePosts,
    codeShares,
    activeDays,
    endorsementsGiven: Number(given?.n ?? 0),
  };
}

/** All server-member ids in a server (for batch workers). */
export async function allServerMemberIds(db: Database, serverId: string): Promise<string[]> {
  const rows = await db
    .select({ id: serverMembers.id })
    .from(serverMembers)
    .where(eq(serverMembers.serverId, serverId));
  return rows.map((r) => r.id);
}

/** All server-member ids across all servers. */
export async function allMemberIds(db: Database): Promise<string[]> {
  const rows = await db.select({ id: serverMembers.id }).from(serverMembers);
  return rows.map((r) => r.id);
}
