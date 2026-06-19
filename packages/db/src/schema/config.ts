import { index, integer, pgTable, real, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { servers } from './servers.js';
import { channelTypeEnum, snowflake, timestamps } from './_shared.js';

/** Per-channel type + optional scoring-weight override. */
export const channelConfigs = pgTable(
  'channel_configs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    channelDiscordId: snowflake('channel_discord_id').notNull(),
    channelType: channelTypeEnum('channel_type').notNull().default('general'),
    /** Optional per-channel multiplier override (admin, bounded). */
    customWeight: real('custom_weight'),
    ...timestamps,
  },
  (t) => ({
    uniqChannel: uniqueIndex('uniq_server_channel').on(t.serverId, t.channelDiscordId),
  }),
);

/** Tier → Discord role mapping + threshold override. */
export const tierConfigs = pgTable(
  'tier_configs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    /** 0–6 (Observer → Legend). */
    tierNumber: integer('tier_number').notNull(),
    minScore: integer('min_score').notNull(),
    discordRoleId: snowflake('discord_role_id'),
    ...timestamps,
  },
  (t) => ({
    uniqTier: uniqueIndex('uniq_server_tier').on(t.serverId, t.tierNumber),
  }),
);

export type ChannelConfig = typeof channelConfigs.$inferSelect;
export type TierConfig = typeof tierConfigs.$inferSelect;
