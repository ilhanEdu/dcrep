import { index, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { servers } from './servers.js';
import { serverMembers } from './members.js';
import { flagStatusEnum, flagTypeEnum, timestamps } from './_shared.js';

/** A surfaced anti-gaming flag awaiting (or having had) mod review. */
export const antiGamingFlags = pgTable(
  'anti_gaming_flags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    flagType: flagTypeEnum('flag_type').notNull(),
    /** Discord/server-member ids implicated. */
    involvedMemberIds: jsonb('involved_member_ids').notNull().default([]),
    evidence: jsonb('evidence').notNull().default({}),
    status: flagStatusEnum('status').notNull().default('pending'),
    reviewedBy: uuid('reviewed_by').references(() => serverMembers.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({
    byServerStatus: index('flag_by_server_status').on(t.serverId, t.status),
  }),
);

export type AntiGamingFlag = typeof antiGamingFlags.$inferSelect;
export type NewAntiGamingFlag = typeof antiGamingFlags.$inferInsert;
