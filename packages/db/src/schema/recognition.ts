import { index, jsonb, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { serverMembers } from './members.js';
import { archetypeEnum, badgeEnum, timestamps } from './_shared.js';

/** One-time earned achievement badges. */
export const badges = pgTable(
  'badges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    badgeType: badgeEnum('badge_type').notNull(),
    earnedAt: timestamp('earned_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => ({
    uniqBadge: uniqueIndex('uniq_member_badge').on(t.serverMemberId, t.badgeType),
  }),
);

/** Computed archetype assignment (1 primary + up to 2 secondary). */
export const archetypes = pgTable(
  'archetypes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' })
      .unique(),
    primaryArchetype: archetypeEnum('primary_archetype').notNull(),
    secondaryArchetypes: jsonb('secondary_archetypes').notNull().default([]),
    computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => ({
    byMember: index('archetype_by_member').on(t.serverMemberId),
  }),
);

export type Badge = typeof badges.$inferSelect;
export type Archetype = typeof archetypes.$inferSelect;
