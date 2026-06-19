import {
  boolean,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  text,
} from 'drizzle-orm/pg-core';
import { servers } from './servers.js';
import { snowflake, tierEnum, timestamps } from './_shared.js';

/** A Discord user (global identity, shared across servers). */
export const members = pgTable('members', {
  id: uuid('id').primaryKey().defaultRandom(),
  discordUserId: snowflake('discord_user_id').notNull().unique(),
  username: text('username').notNull(),
  avatar: text('avatar'),
  /** Account creation, global flags, etc. (used by sybil detection). */
  globalData: jsonb('global_data').notNull().default({}),
  accountCreatedAt: timestamp('account_created_at', { withTimezone: true }),
  ...timestamps,
});

/** A member's per-server standing. The core scoring subject. */
export const serverMembers = pgTable(
  'server_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    tier: tierEnum('tier').notNull().default('observer'),
    score: integer('score').notNull().default(0),
    /** Highest tier ever held — used for decay tier-floor protection. */
    highestTier: tierEnum('highest_tier').notNull().default('observer'),
    vacationMode: boolean('vacation_mode').notNull().default(false),
    optedOut: boolean('opted_out').notNull().default(false),
    isMod: boolean('is_mod').notNull().default(false),
    isAdmin: boolean('is_admin').notNull().default(false),
    trackingStart: timestamp('tracking_start', { withTimezone: true }).notNull().defaultNow(),
    lastActive: timestamp('last_active', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => ({
    uniqMember: uniqueIndex('uniq_server_member').on(t.serverId, t.memberId),
  }),
);

export type Member = typeof members.$inferSelect;
export type ServerMember = typeof serverMembers.$inferSelect;
export type NewServerMember = typeof serverMembers.$inferInsert;
