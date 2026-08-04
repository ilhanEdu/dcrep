import {
  date,
  index,
  integer,
  pgTable,
  real,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { serverMembers } from './members';
import { scoreComponentEnum, tierEnum, timestamps } from './_shared';

/** Append-only ledger of every score-affecting event. */
export const scoreEvents = pgTable(
  'score_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    component: scoreComponentEnum('component').notNull(),
    delta: real('delta').notNull(),
    reason: text('reason'),
    /** Source row id (contribution/reaction/endorsement/penalty). */
    sourceId: uuid('source_id'),
    ...timestamps,
  },
  (t) => ({
    byMember: index('score_event_by_member').on(t.serverMemberId),
  }),
);

/** Daily snapshot of component + total scores (for charts and history). */
export const scoreHistory = pgTable(
  'score_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    qScore: real('q_score').notNull().default(0),
    vScore: real('v_score').notNull().default(0),
    iScore: real('i_score').notNull().default(0),
    cScore: real('c_score').notNull().default(0),
    penalties: real('penalties').notNull().default(0),
    totalScore: integer('total_score').notNull().default(0),
    tier: tierEnum('tier').notNull().default('observer'),
    ...timestamps,
  },
  (t) => ({
    byMemberDate: index('score_history_by_member_date').on(t.serverMemberId, t.date),
    // One snapshot per member per day — makes the daily write a real upsert
    // instead of a racy read-then-insert.
    uniqMemberDate: uniqueIndex('uniq_score_history_member_date').on(t.serverMemberId, t.date),
  }),
);

export type ScoreEvent = typeof scoreEvents.$inferSelect;
export type ScoreHistory = typeof scoreHistory.$inferSelect;
