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

/** Event counts over a trailing window. Raw totals — NOT a funnel; see below. */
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

/** Ordered activation stages, install first and money last. */
export const FUNNEL_ORDER: FunnelEventName[] = [
  'server_registered',
  'server_approved',
  'setup_completed',
  'backfill_completed',
  'checkout_started',
  'plan_activated',
];

export interface CohortFunnelStage {
  event: FunnelEventName;
  servers: number;
  /** Share of the registration cohort that reached this stage, 0–1. */
  ofCohort: number;
}

export interface CohortFunnel {
  /** Servers that registered inside the window — the fixed denominator. */
  cohortSize: number;
  windowDays: number;
  stages: CohortFunnelStage[];
}

/**
 * Activation funnel for the servers that installed during the window.
 *
 * This replaces counting each stage independently over a trailing window, which
 * is what the /admin funnel used to do. That version compared unrelated
 * populations: a server that installed 60 days ago and paid yesterday landed in
 * "Paid" but not "Installed", so a stage could show more servers than the one
 * above it and "% of previous" could read over 100%.
 *
 * Here every stage is measured against one fixed cohort — servers whose first
 * `server_registered` falls in the window — and a stage only counts a server if
 * it reached that stage at or after its own registration. The denominator can't
 * move, so `ofCohort` is always a real proportion.
 *
 * Note the counts are "reached this stage", not "passed through every prior
 * stage": a server that pays without completing setup is counted under
 * `plan_activated` and not under `setup_completed`. That's deliberate — it's a
 * true statement about the cohort, and hiding it would mask exactly the kind of
 * out-of-order activation worth knowing about.
 */
export async function cohortFunnel(db: Database, days = 30): Promise<CohortFunnel> {
  const rows = (await db.execute(sql`
    WITH cohort AS (
      SELECT server_id, min(created_at) AS registered_at
      FROM funnel_events
      WHERE event = 'server_registered'
        -- Computed in SQL, not bound as a JS Date. Binding a Date into a raw
        -- execute template made the driver serialize it in a context it
        -- described as text, so this query threw for every caller rather than
        -- returning a funnel. Every other raw query here derives its window
        -- the same way.
        AND created_at >= now() - make_interval(days => ${days})
        AND server_id IS NOT NULL
      GROUP BY server_id
    ),
    reached AS (
      SELECT DISTINCT c.server_id, e.event
      FROM cohort c
      JOIN funnel_events e
        ON e.server_id = c.server_id
       AND e.created_at >= c.registered_at
    )
    SELECT
      event,
      count(*)::int AS servers,
      (SELECT count(*)::int FROM cohort) AS cohort_size
    FROM reached
    GROUP BY event
  `)) as unknown as Record<string, unknown>[];

  const cohortSize = Number(rows[0]?.cohort_size ?? 0);
  const byEvent = new Map(rows.map((r) => [String(r.event), Number(r.servers ?? 0)]));

  return {
    cohortSize,
    windowDays: days,
    stages: FUNNEL_ORDER.map((event) => {
      const servers = byEvent.get(event) ?? 0;
      return {
        event,
        servers,
        ofCohort: cohortSize > 0 ? servers / cohortSize : 0,
      };
    }),
  };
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
