/**
 * Fake "helpful reply" detection.
 *
 * In help channels, a reply only earns help credit if it clears a length bar
 * (>= 150 chars) OR contains code / a link / numbered steps. Replies that earn
 * credit but receive no reaction within 48h have that credit halved.
 */

import { noFlag, type DetectionResult } from './types.js';
import { FAKE_HELPFUL } from './constants.js';

export interface HelpReply {
  memberId: string;
  length: number;
  hasCodeBlock: boolean;
  linkCount: number;
  hasSteps: boolean;
  postedAt: Date;
  firstReactionAt: Date | null;
}

/** Does the reply meet the substance bar to count as a real help answer? */
export function qualifiesAsHelpful(reply: HelpReply): boolean {
  return (
    reply.length >= FAKE_HELPFUL.minLength ||
    reply.hasCodeBlock ||
    reply.linkCount > 0 ||
    reply.hasSteps
  );
}

/**
 * Returns the credit multiplier for a help reply:
 *  0   — doesn't qualify (fake-helpful)
 *  0.5 — qualifies but no reaction within 48h
 *  1   — qualifies and validated
 */
export function helpCreditMultiplier(reply: HelpReply, now: Date = new Date()): number {
  if (!qualifiesAsHelpful(reply)) return 0;
  const windowMs = FAKE_HELPFUL.noReactionHours * 3_600_000;
  const elapsed = now.getTime() - reply.postedAt.getTime();
  const reactedInWindow =
    reply.firstReactionAt !== null &&
    reply.firstReactionAt.getTime() - reply.postedAt.getTime() <= windowMs;
  if (!reactedInWindow && elapsed >= windowMs) return FAKE_HELPFUL.halveFactor;
  return 1;
}

export function detectFakeHelpful(reply: HelpReply, now: Date = new Date()): DetectionResult {
  if (qualifiesAsHelpful(reply)) return noFlag('fake_helpful');
  return {
    flagged: true,
    flagType: 'fake_helpful',
    involvedMemberIds: [reply.memberId],
    evidence: { length: reply.length, reason: 'below_help_substance_bar' },
    action: { weightMultiplier: 0 },
  };
}
