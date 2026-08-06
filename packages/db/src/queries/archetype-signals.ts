/**
 * Gather the behavioral signals an archetype assignment needs for a member,
 * from stored contributions / endorsements. Used by the monthly archetype worker.
 */

import { and, eq, gt, gte, sql } from 'drizzle-orm';
import type { ArchetypeSignals } from '@dcrep/scoring';
import type { Database } from '../client';
import { archetypes, contributions, endorsements, serverMembers } from '../schema/index';
import type { Archetype } from '../schema/index';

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
export interface UpsertArchetypeInput {
  serverMemberId: string;
  primaryArchetype: Archetype['primaryArchetype'];
  secondaryArchetypes: unknown;
  computedAt: Date;
}

/**
 * Write a member's archetype assignment.
 *
 * `server_member_id` is unique, so this is a real upsert. The worker used to
 * select-then-insert-or-update in the application, which is a check-then-act
 * race that two overlapping runs could turn into a unique-violation crash
 * mid-sweep.
 */
export async function upsertArchetype(
  db: Database,
  input: UpsertArchetypeInput,
): Promise<void> {
  await db
    .insert(archetypes)
    .values({
      serverMemberId: input.serverMemberId,
      primaryArchetype: input.primaryArchetype,
      secondaryArchetypes: input.secondaryArchetypes as never,
      computedAt: input.computedAt,
    })
    .onConflictDoUpdate({
      target: archetypes.serverMemberId,
      set: {
        primaryArchetype: input.primaryArchetype,
        secondaryArchetypes: input.secondaryArchetypes as never,
        computedAt: input.computedAt,
      },
    });
}

export async function allMemberIds(db: Database): Promise<string[]> {
  const rows = await db.select({ id: serverMembers.id }).from(serverMembers);
  return rows.map((r) => r.id);
}

/**
 * One keyset-paginated page of member ids, ordered by id.
 *
 * `allMemberIds` selects every member row on the platform into memory at once,
 * which is the same shape the decay worker was rewritten to avoid — it does not
 * survive a real member count on a 512MB instance. Callers that walk the whole
 * table should page instead.
 */
export async function memberIdPage(
  db: Database,
  opts: { afterId?: string; limit?: number } = {},
): Promise<string[]> {
  const rows = await db
    .select({ id: serverMembers.id })
    .from(serverMembers)
    .where(opts.afterId ? gt(serverMembers.id, opts.afterId) : undefined)
    .orderBy(serverMembers.id)
    .limit(opts.limit ?? 500);
  return rows.map((r) => r.id);
}
