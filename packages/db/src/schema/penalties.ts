import { boolean, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { serverMembers } from './members.js';
import { appealStatusEnum, penaltyTypeEnum, timestamps } from './_shared.js';

export const penalties = pgTable(
  'penalties',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    type: penaltyTypeEnum('type').notNull(),
    /** Positive magnitude subtracted from the final score. */
    amount: integer('amount').notNull(),
    reason: text('reason').notNull(),
    /** Mod who applied it (null for automatic penalties). */
    appliedBy: uuid('applied_by').references(() => serverMembers.id, { onDelete: 'set null' }),
    isAutomatic: boolean('is_automatic').notNull().default(true),
    isReversible: boolean('is_reversible').notNull().default(true),
    reversed: boolean('reversed').notNull().default(false),
    appealId: uuid('appeal_id'),
    ...timestamps,
  },
  (t) => ({
    byMember: index('penalty_by_member').on(t.serverMemberId),
  }),
);

export const appeals = pgTable(
  'appeals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    penaltyId: uuid('penalty_id')
      .notNull()
      .references(() => penalties.id, { onDelete: 'cascade' }),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    status: appealStatusEnum('status').notNull().default('open'),
    resolvedBy: uuid('resolved_by').references(() => serverMembers.id, { onDelete: 'set null' }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => ({
    byMember: index('appeal_by_member').on(t.serverMemberId),
  }),
);

export type Penalty = typeof penalties.$inferSelect;
export type NewPenalty = typeof penalties.$inferInsert;
export type Appeal = typeof appeals.$inferSelect;
