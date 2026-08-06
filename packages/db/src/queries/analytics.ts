/**
 * Web analytics rollups for /admin.
 *
 * All windows are trailing-N-days and every summary is reported alongside the
 * immediately preceding window of the same length, because a bare number
 * ("48 visitors") is not actionable and a direction ("48, up from 31") is.
 */

import { sql } from 'drizzle-orm';
import type { Database } from '../client';
import { webEvents, type NewWebEvent } from '../schema/analytics';

const DAY_MS = 86_400_000;

/**
 * Fire-and-forget event write. Never throws: analytics failing must not turn
 * into a failed request on the page the visitor is actually trying to read.
 */
export async function recordWebEvent(db: Database, event: NewWebEvent): Promise<void> {
  try {
    await db.insert(webEvents).values(event);
  } catch (err) {
    console.error('[analytics] failed to record web event:', err);
  }
}

const num = (v: unknown): number => Number(v ?? 0);

export interface TrafficSummary {
  visitors: number;
  sessions: number;
  pageviews: number;
  /** Share of sessions with exactly one pageview, 0–1. */
  bounceRate: number;
  /** Same metrics over the preceding window of equal length. */
  previous: { visitors: number; sessions: number; pageviews: number; bounceRate: number };
}

/** Headline traffic numbers plus the preceding period, for trend arrows. */
export async function trafficSummary(db: Database, days = 30): Promise<TrafficSummary> {
  const now = Date.now();
  const since = new Date(now - days * DAY_MS);
  const prevSince = new Date(now - 2 * days * DAY_MS);

  const rows = (await db.execute(sql`
    WITH windowed AS (
      SELECT
        visitor_hash,
        session_key,
        created_at >= ${since} AS is_current
      FROM web_events
      WHERE kind = 'pageview' AND created_at >= ${prevSince}
    ),
    per_session AS (
      SELECT session_key, is_current, count(*) AS views
      FROM windowed
      GROUP BY session_key, is_current
    )
    SELECT
      (SELECT count(DISTINCT visitor_hash)::int FROM windowed WHERE is_current)          AS visitors,
      (SELECT count(DISTINCT visitor_hash)::int FROM windowed WHERE NOT is_current)      AS prev_visitors,
      (SELECT count(*)::int FROM windowed WHERE is_current)                              AS pageviews,
      (SELECT count(*)::int FROM windowed WHERE NOT is_current)                          AS prev_pageviews,
      (SELECT count(*)::int FROM per_session WHERE is_current)                           AS sessions,
      (SELECT count(*)::int FROM per_session WHERE NOT is_current)                       AS prev_sessions,
      (SELECT count(*)::int FROM per_session WHERE is_current AND views = 1)             AS bounced,
      (SELECT count(*)::int FROM per_session WHERE NOT is_current AND views = 1)         AS prev_bounced
  `)) as unknown as Record<string, unknown>[];

  const r = rows[0] ?? {};
  const sessions = num(r.sessions);
  const prevSessions = num(r.prev_sessions);

  return {
    visitors: num(r.visitors),
    sessions,
    pageviews: num(r.pageviews),
    bounceRate: sessions > 0 ? num(r.bounced) / sessions : 0,
    previous: {
      visitors: num(r.prev_visitors),
      sessions: prevSessions,
      pageviews: num(r.prev_pageviews),
      bounceRate: prevSessions > 0 ? num(r.prev_bounced) / prevSessions : 0,
    },
  };
}

export interface TrafficDay {
  day: string;
  visitors: number;
  pageviews: number;
}

/**
 * Daily visitors and pageviews, gap-filled.
 *
 * generate_series supplies every date in the window so days with no traffic
 * come back as zeros. Without that a sparkline silently closes the gap between
 * two distant points and reads as steady traffic across a dead week.
 */
export async function trafficTimeseries(db: Database, days = 30): Promise<TrafficDay[]> {
  const rows = (await db.execute(sql`
    WITH days AS (
      SELECT generate_series(
        (now() AT TIME ZONE 'utc')::date - ${days - 1}::int,
        (now() AT TIME ZONE 'utc')::date,
        '1 day'::interval
      )::date AS day
    )
    SELECT
      d.day::text AS day,
      count(DISTINCT e.visitor_hash)::int AS visitors,
      count(e.id)::int AS pageviews
    FROM days d
    LEFT JOIN web_events e
      ON (e.created_at AT TIME ZONE 'utc')::date = d.day
     AND e.kind = 'pageview'
    GROUP BY d.day
    ORDER BY d.day
  `)) as unknown as Record<string, unknown>[];

  return rows.map((r) => ({
    day: String(r.day),
    visitors: num(r.visitors),
    pageviews: num(r.pageviews),
  }));
}

export interface Breakdown {
  label: string;
  visitors: number;
  pageviews: number;
}

/**
 * Group pageviews in the window by one column.
 *
 * `column` is interpolated as raw SQL, so it is restricted to a fixed allowlist
 * rather than accepting a caller-supplied string.
 */
async function breakdown(
  db: Database,
  column: 'path' | 'referrer_host' | 'utm_source' | 'country' | 'device',
  days: number,
  limit: number,
  nullLabel: string,
): Promise<Breakdown[]> {
  const since = new Date(Date.now() - days * DAY_MS);
  const col = sql.raw(`"${column}"`);

  const rows = (await db.execute(sql`
    SELECT
      coalesce(${col}, ${nullLabel}) AS label,
      count(DISTINCT visitor_hash)::int AS visitors,
      count(*)::int AS pageviews
    FROM web_events
    WHERE kind = 'pageview' AND created_at >= ${since}
    GROUP BY 1
    ORDER BY visitors DESC, pageviews DESC
    LIMIT ${limit}
  `)) as unknown as Record<string, unknown>[];

  return rows.map((r) => ({
    label: String(r.label),
    visitors: num(r.visitors),
    pageviews: num(r.pageviews),
  }));
}

export const topPages = (db: Database, days = 30, limit = 10) =>
  breakdown(db, 'path', days, limit, '(unknown)');

/** Referrer host only. 'direct' covers typed URLs, bookmarks, and apps. */
export const topReferrers = (db: Database, days = 30, limit = 10) =>
  breakdown(db, 'referrer_host', days, limit, 'direct');

export const topSources = (db: Database, days = 30, limit = 10) =>
  breakdown(db, 'utm_source', days, limit, '(none)');

export const topCountries = (db: Database, days = 30, limit = 10) =>
  breakdown(db, 'country', days, limit, '(unknown)');

export const deviceBreakdown = (db: Database, days = 30) =>
  breakdown(db, 'device', days, 5, 'unknown');

export interface ConversionCounts {
  visitors: number;
  inviteClicks: number;
  ctaClicks: number;
  /** Share of visitors who clicked through to add the bot, 0–1. */
  inviteRate: number;
}

/**
 * Top-of-funnel conversion: of the people who showed up, how many clicked
 * through to actually add the bot.
 *
 * This deliberately stops at the click. Linking an anonymous visitor to the
 * guild that later installs would require an identifier that survives the
 * Discord OAuth round trip, which is exactly the cross-context tracking the
 * privacy model rules out. The server-side cohort funnel picks the story up
 * from `server_registered`.
 */
export async function conversionCounts(db: Database, days = 30): Promise<ConversionCounts> {
  const since = new Date(Date.now() - days * DAY_MS);

  const rows = (await db.execute(sql`
    SELECT
      count(DISTINCT visitor_hash) FILTER (WHERE kind = 'pageview')::int     AS visitors,
      count(DISTINCT visitor_hash) FILTER (WHERE kind = 'invite_click')::int AS invite_clicks,
      count(DISTINCT visitor_hash) FILTER (WHERE kind = 'cta_click')::int    AS cta_clicks
    FROM web_events
    WHERE created_at >= ${since}
  `)) as unknown as Record<string, unknown>[];

  const r = rows[0] ?? {};
  const visitors = num(r.visitors);
  const inviteClicks = num(r.invite_clicks);

  return {
    visitors,
    inviteClicks,
    ctaClicks: num(r.cta_clicks),
    inviteRate: visitors > 0 ? inviteClicks / visitors : 0,
  };
}

/**
 * Delete analytics rows older than the retention window.
 *
 * Called from the bot's cleanup worker alongside the existing content
 * anonymization. The visitor hash already rotates daily, so this is about
 * keeping the table small rather than about re-anonymizing anything.
 */
export async function purgeStaleWebEvents(db: Database, olderThanDays: number): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanDays * DAY_MS);
  const rows = (await db.execute(sql`
    DELETE FROM web_events WHERE created_at < ${cutoff} RETURNING id
  `)) as unknown as unknown[];
  return rows.length;
}
