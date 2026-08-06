import { boolean, index, pgTable, real, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { contributions } from './contributions';
import { serverMembers } from './members';
import { tierEnum, timestamps } from './_shared';

/** A reaction on a contribution (validation signal). */
export const reactions = pgTable(
  'reactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contributionId: uuid('contribution_id')
      .notNull()
      .references(() => contributions.id, { onDelete: 'cascade' }),
    reactorServerMemberId: uuid('reactor_server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    emoji: varchar('emoji', { length: 64 }).notNull(),
    /** Snapshot of the reactor's tier at reaction time (for weighting). */
    reactorTier: tierEnum('reactor_tier').notNull().default('observer'),
    weight: real('weight').notNull().default(0),
    isTradingFlagged: boolean('is_trading_flagged').notNull().default(false),
    ...timestamps,
  },
  (t) => ({
    byContribution: index('reaction_by_contribution').on(t.contributionId),
    byReactor: index('reaction_by_reactor').on(t.reactorServerMemberId),
    // One reaction per (contribution, reactor, emoji) — Discord can redeliver
    // reactionAdd, and a duplicate row inflates the target's Validation score.
    uniqReaction: uniqueIndex('uniq_reaction_contribution_reactor_emoji').on(
      t.contributionId,
      t.reactorServerMemberId,
      t.emoji,
    ),
  }),
);

export type Reaction = typeof reactions.$inferSelect;
export type NewReaction = typeof reactions.$inferInsert;
