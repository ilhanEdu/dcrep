/**
 * The single definition of what a message is worth.
 *
 * Three paths score messages — live (`messageCreate`), edits within the
 * re-score window (`messageUpdate`), and the setup-time history replay
 * (`backfill`) — and each had grown its own copy of this arithmetic. They had
 * already drifted apart in three ways that all favoured the gamer:
 *
 *  - the edit path skipped the channel-flooding multiplier, so flooding a
 *    channel and then editing each message restored full credit;
 *  - the edit and backfill paths quantized with `Math.round` where the live
 *    path uses `round()` (two decimals), so the same text stored a different
 *    number depending on how it arrived;
 *  - backfill granted `help_answer` to any thread reply in a help channel with
 *    no substance bar, handing help credit to "thanks!" for the whole replayed
 *    history.
 *
 * Keeping the rules in one pure function is what stops that recurring: callers
 * supply the facts they had to read anyway, and the scoring itself has exactly
 * one implementation to change.
 */

import { round } from '@dcrep/shared';
import type { ChannelType, ContributionFeatures, ContributionType } from '@dcrep/shared';
import { scoreContributionQuality } from '@dcrep/scoring';
import { floodingMultiplier, qualifiesAsHelpful } from '@dcrep/anti-gaming';

export interface ScoreMessageInput {
  content: string;
  channelType: ChannelType;
  /** Admin-configured per-channel multiplier (1 = no override). */
  channelWeight: number;
  features: ContributionFeatures;
  /** Same content hash already seen from this member inside the window. */
  isDuplicate: boolean;
  /**
   * How many messages this member already had in this channel in the trailing
   * 24h, *excluding* the one being scored. Callers that count after the row
   * exists must subtract it.
   */
  priorTodayInChannel: number;
  serverMemberId: string;
  postedAt: Date;
}

export interface ScoredMessage {
  /** Final per-contribution quality, 0–100, two decimals. */
  quality: number;
  /** What to store in `contributions.type`. */
  type: ContributionType;
  /** A thread reply in a help channel — subject to the substance bar. */
  isHelpReply: boolean;
  /** False only when `isHelpReply` and the reply fell short of that bar. */
  helpfulQualifies: boolean;
}

export function scoreMessage(input: ScoreMessageInput): ScoredMessage {
  const { features } = input;

  // §11 — fake-helpful gate: a help-channel reply only earns help credit if it
  // clears the substance bar (length / code / link / steps).
  const isHelpReply = input.channelType === 'help' && features.isThreadReply;
  const helpfulQualifies =
    !isHelpReply ||
    qualifiesAsHelpful({
      memberId: input.serverMemberId,
      length: features.length,
      hasCodeBlock: features.hasCodeBlock,
      linkCount: features.linkCount,
      hasSteps: features.hasSteps,
      postedAt: input.postedAt,
      firstReactionAt: null,
    });

  let quality = scoreContributionQuality({
    content: input.content,
    channelType: input.channelType,
    features,
    isDuplicate: input.isDuplicate,
  });

  // §11 — channel-flooding diminishing returns: the Nth message in this channel
  // over the trailing 24h is worth a shrinking fraction (1.0, 0.6, 0.36, …).
  const floodFactor = floodingMultiplier(Math.max(0, input.priorTodayInChannel));
  if (floodFactor < 1) quality = round(quality * floodFactor);

  // Admin-configured per-channel weight override (default 1).
  if (input.channelWeight !== 1) quality = round(quality * input.channelWeight);

  return {
    quality,
    type: isHelpReply && helpfulQualifies ? 'help_answer' : 'message',
    isHelpReply,
    helpfulQualifies,
  };
}
