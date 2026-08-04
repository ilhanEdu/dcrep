/**
 * Reaction + endorsement persistence (validation signals).
 */

import { and, eq } from 'drizzle-orm';
import type { EndorsementType, Tier } from '@dcrep/shared';
import type { Database } from '../client';
import { contributions, endorsements, reactions } from '../schema/index';

export interface RecordReactionInput {
  messageDiscordId: string;
  reactorServerMemberId: string;
  emoji: string;
  reactorTier: Tier;
  weight: number;
}

/**
 * Record a reaction against the contribution for a message. Returns the
 * author's serverMemberId so the caller can enqueue a recompute, or null if
 * the message isn't a tracked contribution.
 */
export async function recordReaction(
  db: Database,
  input: RecordReactionInput,
): Promise<string | null> {
  const [contribution] = await db
    .select({ id: contributions.id, authorId: contributions.serverMemberId })
    .from(contributions)
    .where(eq(contributions.messageDiscordId, input.messageDiscordId))
    .limit(1);
  if (!contribution) return null;

  // Self-reactions don't count.
  if (contribution.authorId === input.reactorServerMemberId) return null;

  // Idempotent per (contribution, reactor, emoji): a redelivered reactionAdd
  // would otherwise insert a second row and inflate the author's Validation.
  const inserted = await db
    .insert(reactions)
    .values({
      contributionId: contribution.id,
      reactorServerMemberId: input.reactorServerMemberId,
      emoji: input.emoji,
      reactorTier: input.reactorTier,
      weight: input.weight,
    })
    .onConflictDoNothing({
      target: [reactions.contributionId, reactions.reactorServerMemberId, reactions.emoji],
    })
    .returning({ id: reactions.id });

  // Nothing changed → no recompute needed for this duplicate delivery.
  if (inserted.length === 0) return null;
  return contribution.authorId;
}

export async function removeReaction(
  db: Database,
  messageDiscordId: string,
  reactorServerMemberId: string,
  emoji: string,
): Promise<string | null> {
  const [contribution] = await db
    .select({ id: contributions.id, authorId: contributions.serverMemberId })
    .from(contributions)
    .where(eq(contributions.messageDiscordId, messageDiscordId))
    .limit(1);
  if (!contribution) return null;

  await db
    .delete(reactions)
    .where(
      and(
        eq(reactions.contributionId, contribution.id),
        eq(reactions.reactorServerMemberId, reactorServerMemberId),
        eq(reactions.emoji, emoji),
      ),
    );
  return contribution.authorId;
}

export interface RecordEndorsementInput {
  endorserServerMemberId: string;
  targetServerMemberId: string;
  type: EndorsementType;
  weight: number;
  reason?: string;
  contributionId?: string;
  /** Set when the endorser is a likely sybil (new / zero-contribution account). */
  sybilFlagged?: boolean;
}

export async function recordEndorsement(
  db: Database,
  input: RecordEndorsementInput,
): Promise<void> {
  await db.insert(endorsements).values({
    endorserServerMemberId: input.endorserServerMemberId,
    targetServerMemberId: input.targetServerMemberId,
    type: input.type,
    weight: input.weight,
    reason: input.reason ?? null,
    contributionId: input.contributionId ?? null,
    sybilFlagged: input.sybilFlagged ?? false,
  });
}
