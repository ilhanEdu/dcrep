/**
 * Retention cohorts and per-server health for /admin.
 *
 * Both answer questions the platform stats can't: not "how many servers do we
 * have" but "do the servers we got last month still use this?". Install counts
 * only go up, so they can look healthy while every server that ever installed
 * has gone quiet.
 *
 * "Active" throughout means the server produced at least one non-voided
 * contribution in the period. That's the honest signal — a server whose members
 * stopped posting is not being scored, whatever its subscription row says.
 */

import { sql } from 'drizzle-orm';
import type { Database } from '../client';

const num = (v: unknown): number => Number(v ?? 0);

export interface RetentionCohort {
  /** ISO date of the cohort's install week (Monday). */
  week: string;
  size: number;
  /** retained[n] = servers still active n weeks after installing. [0] == size. */
  retained: number[];
}

/**
 * Week-over-week retention, grouped by install week.
 *
 * Cell (cohort, N) counts servers from that install week that were still active
 * N weeks later — the "≥25% active at week 4" question, which install counts
 * can never answer.
 */
export async function retentionCohorts(db: Database, weeks = 8): Promise<RetentionCohort[]> {
  const rows = (await db.execute(sql`
    WITH cohort AS (
      SELECT id AS server_id, date_trunc('week', created_at)::date AS cohort_week
      FROM servers
      WHERE created_at >= date_trunc('week', now()) - make_interval(weeks => ${weeks - 1})
    ),
    sizes AS (
      SELECT cohort_week, count(*)::int AS cohort_size FROM cohort GROUP BY 1
    ),
    activity AS (
      SELECT DISTINCT sm.server_id, date_trunc('week', c.created_at)::date AS active_week
      FROM contributions c
      JOIN server_members sm ON sm.id = c.server_member_id
      WHERE c.voided = false
    ),
    retained AS (
      SELECT
        c.cohort_week,
        -- Both sides are typed date, so the difference is an integer day count.
        ((a.active_week - c.cohort_week) / 7)::int AS week_offset,
        count(DISTINCT c.server_id)::int AS servers
      FROM cohort c
      JOIN activity a
        ON a.server_id = c.server_id
       AND a.active_week >= c.cohort_week
      GROUP BY 1, 2
    )
    SELECT
      s.cohort_week::text AS week,
      s.cohort_size,
      r.week_offset,
      r.servers
    FROM sizes s
    LEFT JOIN retained r ON r.cohort_week = s.cohort_week
    ORDER BY s.cohort_week DESC, r.week_offset
  `)) as unknown as Record<string, unknown>[];

  const byWeek = new Map<string, RetentionCohort>();
  for (const row of rows) {
    const week = String(row.week);
    let cohort = byWeek.get(week);
    if (!cohort) {
      cohort = { week, size: num(row.cohort_size), retained: [] };
      byWeek.set(week, cohort);
    }
    // A cohort with no activity at all comes back as a single null-offset row
    // from the LEFT JOIN; there is nothing to place in the grid.
    if (row.week_offset === null || row.week_offset === undefined) continue;
    cohort.retained[num(row.week_offset)] = num(row.servers);
  }

  // Fill holes so a gap week renders as 0 rather than collapsing the grid.
  for (const cohort of byWeek.values()) {
    for (let i = 0; i < cohort.retained.length; i += 1) {
      cohort.retained[i] ??= 0;
    }
  }

  return [...byWeek.values()];
}

export type HealthStatus = 'active' | 'quiet' | 'dormant' | 'never';

export interface ServerHealth {
  id: string;
  name: string;
  plan: string;
  setupComplete: boolean;
  members: number;
  contributions7d: number;
  contributions30d: number;
  lastActivity: string | null;
  status: HealthStatus;
}

function classify(c7: number, c30: number, last: string | null): HealthStatus {
  if (!last) return 'never';
  if (c7 > 0) return 'active';
  if (c30 > 0) return 'quiet';
  return 'dormant';
}

/**
 * Per-server activity, so a dead install is visibly dead.
 *
 * The servers table alone can't distinguish a thriving community from one that
 * installed the bot and never used it — both are just a row with a plan.
 */
export async function serverHealth(db: Database, limit = 100): Promise<ServerHealth[]> {
  const rows = (await db.execute(sql`
    SELECT
      s.id::text                                                                AS id,
      s.name                                                                    AS name,
      s.plan::text                                                              AS plan,
      s.setup_complete                                                          AS setup_complete,
      count(DISTINCT sm.id)::int                                                AS members,
      count(c.id) FILTER (WHERE c.created_at >= now() - interval '7 days')::int  AS c7,
      count(c.id) FILTER (WHERE c.created_at >= now() - interval '30 days')::int AS c30,
      max(c.created_at)                                                         AS last_activity
    FROM servers s
    LEFT JOIN server_members sm ON sm.server_id = s.id
    LEFT JOIN contributions c   ON c.server_member_id = sm.id AND c.voided = false
    GROUP BY s.id, s.name, s.plan, s.setup_complete
    ORDER BY c7 DESC, c30 DESC, s.created_at DESC
    LIMIT ${limit}
  `)) as unknown as Record<string, unknown>[];

  return rows.map((r) => {
    const last = r.last_activity ? new Date(r.last_activity as string).toISOString() : null;
    const c7 = num(r.c7);
    const c30 = num(r.c30);
    return {
      id: String(r.id),
      name: String(r.name),
      plan: String(r.plan),
      setupComplete: Boolean(r.setup_complete),
      members: num(r.members),
      contributions7d: c7,
      contributions30d: c30,
      lastActivity: last,
      status: classify(c7, c30, last),
    };
  });
}
