import { boolean, index, pgTable, real, text, uuid } from 'drizzle-orm/pg-core';
import { contributions } from './contributions';
import { serverMembers } from './members';
import { endorsementTypeEnum, timestamps } from './_shared';

/** A peer or mod endorsement (validation signal). */
export const endorsements = pgTable(
  'endorsements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    endorserServerMemberId: uuid('endorser_server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    targetServerMemberId: uuid('target_server_member_id')
      .notNull()
      .references(() => serverMembers.id, { onDelete: 'cascade' }),
    /** Optional contribution the endorsement is attached to. */
    contributionId: uuid('contribution_id').references(() => contributions.id, {
      onDelete: 'set null',
    }),
    reason: text('reason'),
    weight: real('weight').notNull().default(0),
    type: endorsementTypeEnum('type').notNull().default('peer'),
    /** Endorser flagged as a likely sybil (new / zero-contribution account). */
    sybilFlagged: boolean('sybil_flagged').notNull().default(false),
    voided: boolean('voided').notNull().default(false),
    ...timestamps,
  },
  (t) => ({
    byTarget: index('endorse_by_target').on(t.targetServerMemberId),
    byEndorser: index('endorse_by_endorser').on(t.endorserServerMemberId),
  }),
);

export type Endorsement = typeof endorsements.$inferSelect;
export type NewEndorsement = typeof endorsements.$inferInsert;
