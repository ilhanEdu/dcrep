/**
 * Shared column helpers + pgEnums used across the schema.
 * Discord snowflake IDs are stored as varchar(20).
 */

import { pgEnum, timestamp, varchar } from 'drizzle-orm/pg-core';

/** Discord snowflake column. */
export const snowflake = (name: string) => varchar(name, { length: 20 });

/** created_at / updated_at present on every table. */
export const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    // Must return a JS value (Date) — returning sql`now()` makes Drizzle call
    // .toISOString() on the SQL object and throw on every UPDATE.
    .$onUpdate(() => new Date()),
};

// ─── Enums (mirror @dcrep/shared unions) ─────────────────────
export const tierEnum = pgEnum('tier', [
  'observer',
  'contributor',
  'regular',
  'trusted',
  'veteran',
  'expert',
  'legend',
]);

export const planEnum = pgEnum('plan', ['free', 'community', 'pro', 'enterprise']);

export const channelTypeEnum = pgEnum('channel_type', [
  'general',
  'help',
  'showcase',
  'discussion',
  'resources',
  'announcements',
  'burst_allowed',
  'excluded',
]);

export const contributionTypeEnum = pgEnum('contribution_type', [
  'message',
  'thread_reply',
  'help_answer',
  'guide',
  'code_share',
  'resource',
]);

export const scoreComponentEnum = pgEnum('score_component', [
  'Q',
  'V',
  'I',
  'C',
  'penalty',
  'decay',
]);

export const endorsementTypeEnum = pgEnum('endorsement_type', ['peer', 'mod_high_value']);

export const penaltyTypeEnum = pgEnum('penalty_type', [
  'spam_burst',
  'duplicate',
  'reaction_trading',
  'endorsement_ring',
  'sybil',
  'channel_flooding',
  'mod_manual',
]);

export const flagTypeEnum = pgEnum('flag_type', [
  'reaction_trading',
  'endorsement_ring',
  'sybil',
  'spam_burst',
  'content_duplication',
  'channel_flooding',
  'mod_abuse',
  'fake_helpful',
]);

export const flagStatusEnum = pgEnum('flag_status', ['pending', 'confirmed', 'dismissed']);

export const appealStatusEnum = pgEnum('appeal_status', [
  'open',
  'resolved_upheld',
  'resolved_reversed',
]);

export const archetypeEnum = pgEnum('archetype', [
  'helper',
  'researcher',
  'builder',
  'curator',
  'mentor',
  'connector',
  'anchor',
]);

export const badgeEnum = pgEnum('badge', [
  'first_blood',
  'problem_solver',
  'community_pillar',
  'streak_master',
  'highly_endorsed',
  'thread_starter',
  'knowledge_base',
  'comeback',
]);

export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'active',
  'trialing',
  'past_due',
  'canceled',
  'incomplete',
]);

// ─── Crypto billing ──────────────────────────────────────────
export const chainEnum = pgEnum('chain', ['ethereum', 'bsc']);

export const billingPeriodEnum = pgEnum('billing_period', ['monthly', 'annual']);

export const cryptoInvoiceStatusEnum = pgEnum('crypto_invoice_status', [
  'pending',
  'paid',
  'expired',
  'failed',
]);

export const promoKindEnum = pgEnum('promo_kind', ['percent', 'fixed', 'free_days']);

export const waitlistStatusEnum = pgEnum('waitlist_status', [
  'pending',
  'contacted',
  'approved',
  'declined',
]);

export const auditActionEnum = pgEnum('audit_action', [
  'config_change',
  'manual_penalty',
  'penalty_reversed',
  'flag_confirmed',
  'flag_dismissed',
  'mod_endorse',
  'score_reset',
  'member_removed',
  'plan_changed',
  'role_mapping_changed',
]);

export const notificationTypeEnum = pgEnum('notification_type', [
  'endorsement',
  'penalty',
  'tier_change',
  'appeal_update',
  'badge_earned',
  'flag_review',
]);
