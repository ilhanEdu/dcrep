/**
 * Impact signal capture (§ Impact, 20% of the base score).
 *
 * The Impact aggregator has always accepted five inputs, and the recompute
 * passed zeros for three of them while nothing ever wrote the other two — so I
 * was 0 for every member and a fifth of the score was unreachable. These
 * writers record the signals; `recomputeMemberScore` reads them back.
 *
 * Every signal counts *distinct other members*, never raw events: one friend
 * replying fifty times is one reference, and the author's own replies, links,
 * bookmarks and "solved" marks are ignored.
 */

import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../client';
import { bookmarks, contributions } from '../schema/index';

/** Internal accumulators stored beside the public ContributionFeatures. */
export interface ImpactFeatures {
  /** Server-member ids of others who replied to this message. */
  refBy?: string[];
  /** Server-member ids of others who linked to it from another channel. */
  xrefBy?: string[];
  /** ISO time of the latest engagement by someone other than the author. */
  lastEngagedAt?: string;
  /** The thread's asker marked this answer as the solution. */
  solved?: boolean;
  [k: string]: unknown;
}

async function findTarget(db: Database, messageDiscordId: string) {
  const [c] = await db
    .select({
      id: contributions.id,
      authorId: contributions.serverMemberId,
      channelDiscordId: contributions.channelDiscordId,
      channelType: contributions.channelType,
      features: contributions.features,
    })
    .from(contributions)
    .where(and(eq(contributions.messageDiscordId, messageDiscordId), eq(contributions.voided, false)))
    .limit(1);
  return c;
}

/**
 * A later message replied to (`reply`) or linked from another channel
 * (`crossref`) a tracked contribution. Returns the author's server-member id to
 * recompute, or null when nothing changed.
 *
 * ponytail: read-modify-write on the jsonb, same as bumpThreadEngagement. Two
 * simultaneous references to one message can drop one member from the set;
 * move to a references table if that ever shows up in real data.
 */
export async function recordReference(
  db: Database,
  targetMessageDiscordId: string,
  byServerMemberId: string,
  kind: 'reply' | 'crossref',
  now: Date = new Date(),
): Promise<string | null> {
  const c = await findTarget(db, targetMessageDiscordId);
  if (!c || c.authorId === byServerMemberId) return null;

  const f = (c.features ?? {}) as ImpactFeatures;
  const key = kind === 'reply' ? 'refBy' : 'xrefBy';
  const members = new Set(f[key] ?? []);
  members.add(byServerMemberId);

  await db
    .update(contributions)
    .set({ features: { ...f, [key]: [...members], lastEngagedAt: now.toISOString() } })
    .where(eq(contributions.id, c.id));
  return c.authorId;
}

/** A member saved a message (🔖). Idempotent per (contribution, member). */
export async function recordBookmark(
  db: Database,
  messageDiscordId: string,
  byServerMemberId: string,
): Promise<string | null> {
  const c = await findTarget(db, messageDiscordId);
  if (!c || c.authorId === byServerMemberId) return null;

  const [existing] = await db
    .select({ id: bookmarks.id })
    .from(bookmarks)
    .where(and(eq(bookmarks.contributionId, c.id), eq(bookmarks.byServerMemberId, byServerMemberId)))
    .limit(1);
  if (existing) return null;

  await db.insert(bookmarks).values({ contributionId: c.id, byServerMemberId });
  return c.authorId;
}

/** The member took their bookmark back. */
export async function removeBookmark(
  db: Database,
  messageDiscordId: string,
  byServerMemberId: string,
): Promise<string | null> {
  const c = await findTarget(db, messageDiscordId);
  if (!c) return null;
  const removed = await db
    .delete(bookmarks)
    .where(and(eq(bookmarks.contributionId, c.id), eq(bookmarks.byServerMemberId, byServerMemberId)))
    .returning({ id: bookmarks.id });
  return removed.length > 0 ? c.authorId : null;
}

/**
 * The asker marked an answer in their help thread as the solution (✅).
 *
 * The caller has already verified the reactor owns the thread. Only help
 * channels qualify, the asker cannot solve their own message, and a thread has
 * one solution: 25 points per answer would otherwise make "tick every reply"
 * the cheapest farm in the product.
 */
export async function markSolved(
  db: Database,
  messageDiscordId: string,
  byServerMemberId: string,
  now: Date = new Date(),
): Promise<string | null> {
  const c = await findTarget(db, messageDiscordId);
  if (!c || c.authorId === byServerMemberId || c.channelType !== 'help') return null;

  const [already] = await db
    .select({ id: contributions.id })
    .from(contributions)
    .where(
      and(
        eq(contributions.channelDiscordId, c.channelDiscordId),
        sql`${contributions.features} ->> 'solved' = 'true'`,
      ),
    )
    .limit(1);
  if (already) return null;

  const f = (c.features ?? {}) as ImpactFeatures;
  await db
    .update(contributions)
    .set({ features: { ...f, solved: true, lastEngagedAt: now.toISOString() } })
    .where(eq(contributions.id, c.id));
  return c.authorId;
}
