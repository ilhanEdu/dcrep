/**
 * Impact component (I) — 20% of the base score.
 *
 * Measures durable usefulness: bookmarks/saves, being referenced by later
 * messages, marking help threads solved, cross-channel references, and content
 * longevity (still engaged with days later).
 */

import { clamp, round } from '@dcrep/shared';
import { IMPACT } from './constants.js';

export interface ImpactSignals {
  /** Per-contribution count of distinct members who bookmarked it. */
  bookmarkMemberCounts: number[];
  /** Number of later messages that reference the member's contributions. */
  replyReferences: number;
  /** Help/question threads the member's answer marked solved. */
  solvedThreads: number;
  /** References from other channels. */
  crossReferences: number;
  /** Contributions still engaged with after `longevityDays`. */
  longLivedContributions: number;
}

export function rawImpactPoints(s: ImpactSignals): number {
  const im = IMPACT;
  let points = 0;

  for (const count of s.bookmarkMemberCounts) {
    if (count >= im.bookmarkMinMembers) points += im.bookmarkPoints;
  }
  points += s.replyReferences * im.replyReferencePoints;
  points += s.solvedThreads * im.solvedThreadPoints;
  points += s.crossReferences * im.crossReferencePoints;
  points += s.longLivedContributions * im.longevityPoints;

  return round(points);
}

/** Member-level I (0–100). */
export function aggregateImpact(s: ImpactSignals): number {
  const points = rawImpactPoints(s);
  const score = 100 * (1 - Math.exp(-points / IMPACT.saturationPoints));
  return round(clamp(score, 0, 100));
}
