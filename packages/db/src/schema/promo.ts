import { boolean, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { servers } from './servers';
import { planEnum, promoKindEnum, snowflake, timestamps } from './_shared';

/**
 * Promo codes for crypto checkout. Supports percent / fixed-amount / free-days
 * discounts, manual kill-switch (`active`), time-bound validity (`startsAt` /
 * `expiresAt`), global + per-user usage caps, optional plan restriction, and
 * optional binding to a single Discord user (→ unique per-user codes).
 */
export const promoCodes = pgTable('promo_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(), // stored uppercase
  kind: promoKindEnum('kind').notNull(),
  /** percent: 1-100 · fixed: USD cents off · free_days: days granted free */
  value: integer('value').notNull(),
  planRestriction: planEnum('plan_restriction'), // null = any paid plan
  /** Bind to one Discord user id → a code only that user can redeem. */
  boundDiscordId: snowflake('bound_discord_id'),
  maxRedemptions: integer('max_redemptions'), // null = unlimited
  redemptionCount: integer('redemption_count').notNull().default(0),
  perUserLimit: integer('per_user_limit').notNull().default(1), // 0 = unlimited
  active: boolean('active').notNull().default(true), // manual kill-switch
  startsAt: timestamp('starts_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdByDiscordId: snowflake('created_by_discord_id').notNull(),
  ...timestamps,
});

export const promoRedemptions = pgTable('promo_redemptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  promoId: uuid('promo_id')
    .notNull()
    .references(() => promoCodes.id, { onDelete: 'cascade' }),
  serverId: uuid('server_id').references(() => servers.id, { onDelete: 'set null' }),
  discordUserId: snowflake('discord_user_id').notNull(),
  invoiceId: uuid('invoice_id'),
  redeemedAt: timestamp('redeemed_at', { withTimezone: true }).notNull().defaultNow(),
});

export type PromoCode = typeof promoCodes.$inferSelect;
export type NewPromoCode = typeof promoCodes.$inferInsert;
export type PromoRedemption = typeof promoRedemptions.$inferSelect;
