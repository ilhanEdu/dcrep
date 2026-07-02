import { index, jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/**
 * Persisted worker-job clock. The scheduler reads these on boot and runs any
 * job whose interval has elapsed, so daily/weekly/monthly jobs survive
 * restarts and deploys instead of resetting their timers (a bare setInterval
 * never fires if the process is recycled within the interval).
 */
export const jobRuns = pgTable('job_runs', {
  job: varchar('job', { length: 64 }).primaryKey(),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }).notNull(),
});

export type JobRun = typeof jobRuns.$inferSelect;

/**
 * Activation-funnel events (install → setup → first value → payment). Written
 * at key product moments so the operator can see where servers drop off.
 */
export const funnelEvents = pgTable(
  'funnel_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** dcRep server id where the event happened (null for platform-level events). */
    serverId: uuid('server_id'),
    event: varchar('event', { length: 64 }).notNull(),
    meta: jsonb('meta').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byEvent: index('funnel_by_event').on(t.event, t.createdAt),
    byServer: index('funnel_by_server').on(t.serverId),
  }),
);

export type FunnelEvent = typeof funnelEvents.$inferSelect;
