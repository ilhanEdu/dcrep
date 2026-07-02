import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { servers } from './servers';
import { serverMembers } from './members';
import { timestamps } from './_shared';

/**
 * The server "brain" — plain-English, admin-editable instructions that tell
 * the AI judge what quality means in THIS community. Rebuilt into the judge
 * prompt on every call, so the AI's per-server memory is exact DB state.
 * `version` bumps on every edit and keys the ai_scores cache.
 */
export const serverBrains = pgTable('server_brains', {
  serverId: uuid('server_id')
    .primaryKey()
    .references(() => servers.id, { onDelete: 'cascade' }),
  /** "Support server for the Foo SDK" — one sentence. */
  about: text('about').notNull().default(''),
  /** Value chips, e.g. ["helpful_answers","deep_discussion"]. */
  values: jsonb('values').notNull().default([]),
  /** Plain text: "referral links, price hype". */
  neverRewarded: text('never_rewarded').notNull().default(''),
  /** Free-text notes for the AI ("our slang: 'ape' = buy fast"). Length-capped at the API layer. */
  knowledge: text('knowledge').notNull().default(''),
  /** Preset/server this brain was copied from (share-codes). */
  adoptedFrom: text('adopted_from'),
  version: integer('version').notNull().default(1),
  /**
   * Judge provider config (BYOK). 'platform' = operator's key + model;
   * anything else = the admin's own provider + key (encrypted at rest).
   */
  aiProvider: varchar('ai_provider', { length: 32 }).notNull().default('platform'),
  aiModel: varchar('ai_model', { length: 128 }),
  aiBaseUrl: text('ai_base_url'),
  /** AES-256-GCM encrypted admin API key ("enc:v1:..."), never plaintext. */
  aiApiKeyEnc: text('ai_api_key_enc'),
  /**
   * The blend flip (§9): when true, AI verdicts blend into contribution
   * quality (30% heuristic / 70% AI). Gated behind the per-server eval —
   * enough taught examples + agreement — enforced in the toggle action.
   */
  blendEnabled: boolean('blend_enabled').notNull().default(false),
  ...timestamps,
});

export const brainVerdictEnum = pgEnum('brain_verdict', ['great', 'ok', 'junk']);
export const brainExampleSourceEnum = pgEnum('brain_example_source', [
  'manual',
  'endorse',
  'flag',
]);

/** Teach-by-example memory: admin 👍/👎 clicks + auto-harvested signals. */
export const brainExamples = pgTable(
  'brain_examples',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    /** Trimmed message text (~500 chars) the verdict applies to. */
    contentExcerpt: text('content_excerpt').notNull(),
    /** Hash of the ORIGINAL message when known — links the example to its
     *  ai_scores row for the agreement (eval-gate) computation. */
    contentHash: varchar('content_hash', { length: 64 }),
    verdict: brainVerdictEnum('verdict').notNull(),
    /** Optional "why" in the admin's own words. */
    adminNote: text('admin_note'),
    source: brainExampleSourceEnum('source').notNull().default('manual'),
    ...timestamps,
  },
  (t) => ({
    byServer: index('brain_example_by_server').on(t.serverId, t.createdAt),
  }),
);

/**
 * AI judgment cache + audit trail. Keyed by (server, content hash, brain
 * version, model) — the same message is never judged twice against the same
 * brain by the same model, while switching models or editing the brain
 * re-judges future messages without rewriting history.
 * Row count per server per month doubles as the budget counter.
 */
export const aiScores = pgTable(
  'ai_scores',
  {
    serverId: uuid('server_id')
      .notNull()
      .references(() => servers.id, { onDelete: 'cascade' }),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    brainVersion: integer('brain_version').notNull().default(1),
    score: real('score').notNull(),
    /** One short sentence: why the AI scored it this way (shown to admins). */
    reason: text('reason').notNull().default(''),
    model: varchar('model', { length: 128 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.serverId, t.contentHash, t.brainVersion, t.model] }),
    byServerCreated: index('ai_score_by_server_created').on(t.serverId, t.createdAt),
  }),
);

/** Generated AI member analyses (Phase 2 week 3 — schema lands with the rest). */
export const memberInsights = pgTable(
  'member_insights',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    /** server_member id of the mod who requested it. */
    requestedBy: uuid('requested_by'),
    /** Structured report: summary, strengths, patterns, concerns, recommendation. */
    report: jsonb('report').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byMember: index('member_insight_by_member').on(t.serverMemberId, t.createdAt),
  }),
);

export type ServerBrain = typeof serverBrains.$inferSelect;
export type BrainExample = typeof brainExamples.$inferSelect;
export type AiScore = typeof aiScores.$inferSelect;
export type MemberInsight = typeof memberInsights.$inferSelect;
