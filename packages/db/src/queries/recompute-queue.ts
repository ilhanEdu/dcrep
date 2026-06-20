/**
 * Durable recompute-queue operations (§4.15). The bot persists pending
 * recomputes here so they survive restarts; the in-memory debounce is just a
 * coalescing fast-path layered on top.
 */

import { asc, inArray, sql } from 'drizzle-orm';
import type { Database } from '../client';
import { recomputeQueue } from '../schema/index';

/** Persist a pending recompute (idempotent). */
export async function enqueueRecompute(db: Database, serverMemberId: string): Promise<void> {
  await db
    .insert(recomputeQueue)
    .values({ serverMemberId })
    .onConflictDoUpdate({ target: recomputeQueue.serverMemberId, set: { enqueuedAt: new Date() } });
}

/** Remove processed members from the durable queue. */
export async function dequeueRecompute(db: Database, serverMemberIds: string[]): Promise<void> {
  if (serverMemberIds.length === 0) return;
  await db.delete(recomputeQueue).where(inArray(recomputeQueue.serverMemberId, serverMemberIds));
}

/** Oldest pending member ids (backlog replay on startup / periodic drain). */
export async function claimRecomputeBacklog(db: Database, limit = 500): Promise<string[]> {
  const rows = await db
    .select({ id: recomputeQueue.serverMemberId })
    .from(recomputeQueue)
    .orderBy(asc(recomputeQueue.enqueuedAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

export async function recomputeQueueDepth(db: Database): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(recomputeQueue);
  return row?.n ?? 0;
}
