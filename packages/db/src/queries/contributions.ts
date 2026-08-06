/**
 * Contribution persistence + voiding (messageCreate / messageDelete / update).
 */

import { and, eq, gte, inArray } from 'drizzle-orm';
import type { ContributionFeatures, ContributionType, ChannelType } from '@dcrep/shared';
import type { Database } from '../client';
import { contributions } from '../schema/index';
import type { Contribution } from '../schema/index';

export interface RecordContributionInput {
  serverMemberId: string;
  channelDiscordId: string;
  channelType: ChannelType;
  messageDiscordId: string;
  contentHash: string;
  /** Raw message text (kept within the active window for similarity checks). */
  content?: string;
  features: ContributionFeatures;
  qualityScore: number;
  type?: ContributionType;
  /**
   * When the contribution actually happened. Defaults to now, which is right
   * for live events and wrong for a history replay: scoring windows, decay and
   * the consistency streak all key off this column, so stamping a 90-day
   * backfill with "now" both inflated the window and collapsed every replayed
   * day into a single active day.
   */
  scoredAt?: Date;
}

/**
 * Record a scored message.
 *
 * Idempotent on `message_discord_id`: the Discord gateway delivers at-least-once
 * and replays events after a resume, so the same message can arrive twice. Each
 * arrival used to insert a second contribution and score the member again.
 * Returns the existing row unchanged when the message was already scored.
 */
export async function recordContribution(
  db: Database,
  input: RecordContributionInput,
): Promise<Contribution> {
  const [row] = await db
    .insert(contributions)
    .values({
      serverMemberId: input.serverMemberId,
      channelDiscordId: input.channelDiscordId,
      channelType: input.channelType,
      messageDiscordId: input.messageDiscordId,
      contentHash: input.contentHash,
      content: input.content ?? null,
      features: input.features,
      qualityScore: input.qualityScore,
      type: input.type ?? 'message',
      ...(input.scoredAt ? { scoredAt: input.scoredAt } : {}),
    })
    .onConflictDoNothing({ target: contributions.messageDiscordId })
    .returning();
  if (row) return row;

  const [existing] = await db
    .select()
    .from(contributions)
    .where(eq(contributions.messageDiscordId, input.messageDiscordId))
    .limit(1);
  return existing!;
}

/** Void every contribution tied to a deleted message; returns affected member ids. */
export async function voidContributionsByMessage(
  db: Database,
  messageDiscordId: string,
): Promise<string[]> {
  const rows = await db
    .update(contributions)
    .set({ voided: true })
    .where(eq(contributions.messageDiscordId, messageDiscordId))
    .returning({ serverMemberId: contributions.serverMemberId });
  return [...new Set(rows.map((r) => r.serverMemberId))];
}

/**
 * Void every contribution for a batch of message ids in one statement.
 *
 * Discord delivers a moderator purge as a single `messageDeleteBulk` event, not
 * as N `messageDelete` events — voiding one id at a time would be N round-trips
 * for what is one logical action.
 */
export async function voidContributionsByMessages(
  db: Database,
  messageDiscordIds: string[],
): Promise<string[]> {
  if (messageDiscordIds.length === 0) return [];
  const rows = await db
    .update(contributions)
    .set({ voided: true })
    .where(inArray(contributions.messageDiscordId, messageDiscordIds))
    .returning({ serverMemberId: contributions.serverMemberId });
  return [...new Set(rows.map((r) => r.serverMemberId))];
}

export async function getContributionByMessage(
  db: Database,
  messageDiscordId: string,
): Promise<Contribution | undefined> {
  const [row] = await db
    .select()
    .from(contributions)
    .where(eq(contributions.messageDiscordId, messageDiscordId))
    .limit(1);
  return row;
}

/** Re-score a contribution within the edit window (messageUpdate). */
export async function rescoreContribution(
  db: Database,
  messageDiscordId: string,
  qualityScore: number,
  features: ContributionFeatures,
  contentHash: string,
  content?: string,
  /**
   * Recomputed contribution type. An edit can move a reply across the
   * fake-helpful substance bar in either direction, so leaving the original
   * `help_answer` in place would keep crediting a reply that no longer earns it.
   */
  type?: ContributionType,
): Promise<void> {
  await db
    .update(contributions)
    .set({
      qualityScore,
      features,
      contentHash,
      content: content ?? null,
      ...(type ? { type } : {}),
    })
    .where(eq(contributions.messageDiscordId, messageDiscordId));
}

/** Update only the stored text (edits beyond the re-score window, §4.3). */
export async function updateContributionText(
  db: Database,
  messageDiscordId: string,
  content: string,
  contentHash: string,
): Promise<void> {
  await db
    .update(contributions)
    .set({ content, contentHash })
    .where(eq(contributions.messageDiscordId, messageDiscordId));
}

/** True if this content hash already exists for the member within the window. */
export async function isDuplicateForMember(
  db: Database,
  serverMemberId: string,
  contentHash: string,
  windowHours: number,
): Promise<boolean> {
  const since = new Date(Date.now() - windowHours * 3_600_000);
  const rows = await db
    .select({ id: contributions.id })
    .from(contributions)
    .where(
      and(
        eq(contributions.serverMemberId, serverMemberId),
        eq(contributions.contentHash, contentHash),
        gte(contributions.scoredAt, since),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
