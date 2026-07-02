/**
 * Ops queries — persisted job clock (scheduler) + activation-funnel events.
 */

import { and, eq, gte, sql } from 'drizzle-orm';
import type { Database } from '../client';
import { funnelEvents, jobRuns } from '../schema/ops';

/** Map of job name → last run time, for scheduler catch-up on boot. */
export async function getJobLastRuns(db: Database): Promise<Map<string, Date>> {
  const rows = await db.select().from(jobRuns);
  return new Map(rows.map((r) => [r.job, r.lastRunAt]));
}

/** Record that a job ran (upsert). Called after each attempt. */
export async function markJobRun(db: Database, job: string, at: Date = new Date()): Promise<void> {
  await db
    .insert(jobRuns)
    .values({ job, lastRunAt: at })
    .onConflictDoUpdate({ target: jobRuns.job, set: { lastRunAt: at } });
}

export type FunnelEventName =
  | 'server_registered'
  | 'server_approved'
  | 'setup_completed'
  | 'backfill_completed'
  | 'checkout_started'
  | 'plan_activated';

/** Fire-and-forget funnel event. Never throws — instrumentation must not break flows. */
export async function trackFunnelEvent(
  db: Database,
  event: FunnelEventName,
  serverId: string | null,
  meta: Record<string, unknown> = {},
): Promise<void> {
  try {
    await db.insert(funnelEvents).values({ serverId, event, meta });
  } catch (err) {
    console.error(`[funnel] failed to record ${event}:`, err);
  }
}

/** Event counts over a trailing window (for the /admin funnel overview). */
export async function funnelCounts(
  db: Database,
  days = 30,
): Promise<{ event: string; count: number; servers: number }[]> {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await db
    .select({
      event: funnelEvents.event,
      count: sql<number>`count(*)::int`,
      servers: sql<number>`count(distinct ${funnelEvents.serverId})::int`,
    })
    .from(funnelEvents)
    .where(gte(funnelEvents.createdAt, since))
    .groupBy(funnelEvents.event);
  return rows;
}

/** True if this server already has a given funnel event (dedupe one-time events). */
export async function hasFunnelEvent(
  db: Database,
  serverId: string,
  event: FunnelEventName,
): Promise<boolean> {
  const [row] = await db
    .select({ id: funnelEvents.id })
    .from(funnelEvents)
    .where(and(eq(funnelEvents.serverId, serverId), eq(funnelEvents.event, event)))
    .limit(1);
  return Boolean(row);
}
