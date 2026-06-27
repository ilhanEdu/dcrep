import { boolean, jsonb, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { planEnum, snowflake, timestamps } from './_shared';

/** A Discord guild that has installed dcRep. */
export const servers = pgTable('servers', {
  id: uuid('id').primaryKey().defaultRandom(),
  discordGuildId: snowflake('discord_guild_id').notNull().unique(),
  name: text('name').notNull(),
  icon: text('icon'),
  ownerDiscordId: snowflake('owner_discord_id').notNull(),
  plan: planEnum('plan').notNull().default('free'),
  /** Server-level scoring overrides, weights, feature flags, decay rate, etc. */
  config: jsonb('config').notNull().default({}),
  setupComplete: boolean('setup_complete').notNull().default(false),
  /** Whether leaderboards are publicly visible. */
  leaderboardPublic: boolean('leaderboard_public').notNull().default(true),
  announcementChannelId: snowflake('announcement_channel_id'),
  /** Platform-level block (rule violation). When set, the bot leaves/ignores the guild. */
  blockedAt: timestamp('blocked_at', { withTimezone: true }),
  blockReason: text('block_reason'),
  ...timestamps,
});

export type Server = typeof servers.$inferSelect;
export type NewServer = typeof servers.$inferInsert;
