/**
 * Spam-burst detection.
 *
 * 10+ short (<60 char) messages within 5 minutes in a non-social channel is a
 * burst. The 3rd repeated burst applies a −15 penalty and a 2-hour cooldown.
 * Channels marked `burst_allowed` are exempt.
 */

import type { ChannelType } from '@dcrep/shared';
import { noFlag, type DetectionResult } from './types.js';
import { SPAM_BURST } from './constants.js';

export interface BurstMessage {
  at: Date;
  length: number;
  channelType: ChannelType;
}

/** Count distinct bursts in a member's recent messages within one channel. */
export function countBursts(messages: BurstMessage[]): number {
  const short = messages
    .filter((m) => m.length < SPAM_BURST.maxCharsPerMessage)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const windowMs = SPAM_BURST.windowMinutes * 60_000;

  let bursts = 0;
  let start = 0;
  for (let end = 0; end < short.length; end++) {
    while (short[end]!.at.getTime() - short[start]!.at.getTime() > windowMs) start++;
    if (end - start + 1 >= SPAM_BURST.minMessages) {
      bursts++;
      start = end + 1; // non-overlapping bursts
    }
  }
  return bursts;
}

export function detectSpamBurst(
  memberId: string,
  messages: BurstMessage[],
): DetectionResult {
  if (messages.length === 0 || messages[0]!.channelType === 'burst_allowed') {
    return noFlag('spam_burst');
  }

  const bursts = countBursts(messages);
  if (bursts === 0) return noFlag('spam_burst');

  const penalize = bursts >= SPAM_BURST.repeatsBeforePenalty;
  return {
    flagged: true,
    flagType: 'spam_burst',
    involvedMemberIds: [memberId],
    evidence: { bursts, windowMinutes: SPAM_BURST.windowMinutes },
    action: penalize
      ? { penaltyPoints: SPAM_BURST.penaltyPoints, cooldownHours: SPAM_BURST.cooldownHours }
      : {},
  };
}
