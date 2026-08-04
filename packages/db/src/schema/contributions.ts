import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { serverMembers } from './members';
import {
  channelTypeEnum,
  contributionTypeEnum,
  snowflake,
  timestamps,
} from './_shared';

/** The Contribution Object — one scored unit of activity. */
export const contributions = pgTable(
  'contributions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serverMemberId: uuid('server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    channelDiscordId: snowflake('channel_discord_id').notNull(),
    channelType: channelTypeEnum('channel_type').notNull().default('general'),
    messageDiscordId: snowflake('message_discord_id').notNull(),
    /** Normalized content hash for originality / exact-duplicate detection. */
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    /**
     * Raw message text within the active window — used by content-duplication
     * (cosine similarity) and anonymized by the retention worker (§7.4).
     */
    content: text('content'),
    /** Extracted features (length, code, links, structure, thread metadata). */
    features: jsonb('features').notNull().default({}),
    /** Per-contribution quality, 0–100. */
    qualityScore: real('quality_score').notNull().default(0),
    type: contributionTypeEnum('type').notNull().default('message'),
    /** Voided (e.g. message deleted, duplicate) — excluded from scoring. */
    voided: boolean('voided').notNull().default(false),
    scoredAt: timestamp('scored_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => ({
    byMember: index('contrib_by_member').on(t.serverMemberId),
    byMessage: index('contrib_by_message').on(t.messageDiscordId),
    byHash: index('contrib_by_hash').on(t.contentHash),
    // One contribution per Discord message. Gateway redelivery (resume /
    // at-least-once) previously scored the same message more than once.
    uniqMessage: uniqueIndex('uniq_contribution_message').on(t.messageDiscordId),
  }),
);

/** Bookmarks / saves on a contribution (impact signal). */
export const bookmarks = pgTable(
  'bookmarks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contributionId: uuid('contribution_id')
      .notNull()
      .references(() => contributions.id, { onDelete: 'cascade' }),
    byServerMemberId: uuid('by_server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => ({
    byContribution: index('bookmark_by_contribution').on(t.contributionId),
  }),
);

export type Contribution = typeof contributions.$inferSelect;
export type NewContribution = typeof contributions.$inferInsert;
export type Bookmark = typeof bookmarks.$inferSelect;
