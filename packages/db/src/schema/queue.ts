import { index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { serverMembers } from './members';

/**
 * Durable recompute queue (§4.15 resilience). Members needing a score
 * recompute are persisted here so a bot restart/outage never drops pending
 * work — the backlog is replayed on reconnect. Rows are deleted once processed.
 */
export const recomputeQueue = pgTable(
  'recompute_queue',
  {
    serverMemberId: uuid('server_member_id')
      .primaryKey()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    enqueuedAt: timestamp('enqueued_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byEnqueued: index('recompute_queue_by_enqueued').on(t.enqueuedAt),
  }),
);

export type RecomputeQueueRow = typeof recomputeQueue.$inferSelect;
