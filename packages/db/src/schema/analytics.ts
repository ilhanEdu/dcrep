import { index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/**
 * First-party web analytics.
 *
 * The activation funnel in `funnel_events` starts at `server_registered` — the
 * moment the bot joins a guild. Everything before that (who visited, what they
 * read, where they came from, how many bounced off /pricing) was invisible,
 * which is exactly the top of the funnel you need to answer "is the landing
 * page working?".
 *
 * Privacy model — this is deliberately not a third-party tracker:
 *
 *  - **No cookies, no localStorage.** Nothing is written to the visitor's
 *    device, so no consent banner is required and nothing survives the session.
 *  - **No raw IP is ever stored.** `visitor_hash` is
 *    sha256(ip + user-agent + secret salt + UTC date), so the same person is
 *    countable within a day and uncorrelatable across days. The daily rotation
 *    is what makes it pseudonymous rather than a persistent identifier — it
 *    self-expires whether or not anyone remembers to purge it.
 *  - **No cross-site identity.** Only the referrer *host* is kept, never the
 *    full referring URL, which can carry search terms or private path segments.
 *
 * This is the Plausible/Umami approach, and it keeps the promise made on
 * /docs/privacy rather than quietly undercutting it.
 */
export const webEvents = pgTable(
  'web_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** 'pageview' | 'invite_click' | 'cta_click' */
    kind: varchar('kind', { length: 32 }).notNull(),
    /** Daily-rotating pseudonymous visitor id. See the note above. */
    visitorHash: varchar('visitor_hash', { length: 64 }).notNull(),
    /** Groups events into a visit, for session and bounce counts. */
    sessionKey: varchar('session_key', { length: 64 }).notNull(),
    /** Pathname only — query strings can carry personal data. */
    path: varchar('path', { length: 512 }).notNull(),
    /** Host only, never the full referring URL. */
    referrerHost: varchar('referrer_host', { length: 255 }),
    utmSource: varchar('utm_source', { length: 128 }),
    utmMedium: varchar('utm_medium', { length: 128 }),
    utmCampaign: varchar('utm_campaign', { length: 128 }),
    /** ISO-3166 alpha-2, from the CDN's geo header. Country granularity only. */
    country: varchar('country', { length: 2 }),
    /** 'desktop' | 'mobile' | 'tablet' | 'bot' */
    device: varchar('device', { length: 16 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    // Every dashboard query is windowed by time, so this is the workhorse.
    byCreatedAt: index('web_events_by_created').on(t.createdAt),
    byKind: index('web_events_by_kind').on(t.kind, t.createdAt),
    // Bounce rate counts events per session; sessions per visitor drives the
    // unique-visitor totals.
    bySession: index('web_events_by_session').on(t.sessionKey),
    byVisitor: index('web_events_by_visitor').on(t.visitorHash, t.createdAt),
  }),
);

export type WebEvent = typeof webEvents.$inferSelect;
export type NewWebEvent = typeof webEvents.$inferInsert;
