/**
 * Content-duplication detection.
 *
 * Per author, within a 7-day window, any message with >= 80% cosine similarity
 * to a previous one is a duplicate: −5 points per instance and voided quality.
 */

import { cosineSimilarity } from '@dcrep/shared';
import { noFlag, type DetectionResult } from './types.js';
import { CONTENT_DUPLICATION } from './constants.js';

export interface AuthoredMessage {
  id: string;
  content: string;
  at: Date;
}

/**
 * Compare a new message against the author's prior messages in the window.
 * Returns a flag when a near-duplicate is found.
 */
export function detectDuplicate(
  authorId: string,
  candidate: AuthoredMessage,
  priorMessages: AuthoredMessage[],
  now: Date = new Date(),
): DetectionResult {
  const windowMs = CONTENT_DUPLICATION.windowDays * 86_400_000;
  const recent = priorMessages.filter(
    (m) => m.id !== candidate.id && now.getTime() - m.at.getTime() <= windowMs,
  );

  let best = 0;
  let matchId: string | null = null;
  for (const m of recent) {
    const sim = cosineSimilarity(candidate.content, m.content);
    if (sim > best) {
      best = sim;
      matchId = m.id;
    }
  }

  if (best < CONTENT_DUPLICATION.similarityThreshold) return noFlag('content_duplication');

  return {
    flagged: true,
    flagType: 'content_duplication',
    involvedMemberIds: [authorId],
    evidence: { similarity: Math.round(best * 100) / 100, matchedMessageId: matchId },
    action: { penaltyPoints: CONTENT_DUPLICATION.penaltyPerInstance, weightMultiplier: 0 },
  };
}
