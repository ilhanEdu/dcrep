/**
 * Sybil detection.
 *
 * Endorsements from brand-new accounts (< 14 days) or zero-contribution
 * accounts get a reduced weight (0.2). When >= 3 such accounts endorse the same
 * target, the cluster is flagged as a likely sybil ring.
 */

import { daysBetween } from '@dcrep/shared';
import { noFlag, type DetectionResult } from './types.js';
import { SYBIL } from './constants.js';

export interface Endorser {
  endorserId: string;
  targetId: string;
  accountCreatedAt: Date;
  contributionCount: number;
  at: Date;
}

/** True if this endorser should be down-weighted (new or zero-contribution). */
export function isSuspectEndorser(e: Endorser, now: Date = new Date()): boolean {
  const ageDays = daysBetween(now, e.accountCreatedAt);
  return ageDays < SYBIL.newAccountDays || e.contributionCount === 0;
}

/** The weight an endorsement should carry given sybil suspicion. */
export function sybilWeight(e: Endorser, baseWeight: number, now: Date = new Date()): number {
  return isSuspectEndorser(e, now) ? Math.min(baseWeight, SYBIL.suspectWeight) : baseWeight;
}

export function detectSybilClusters(
  endorsers: Endorser[],
  now: Date = new Date(),
): DetectionResult[] {
  const byTarget = new Map<string, Endorser[]>();
  for (const e of endorsers) {
    if (!isSuspectEndorser(e, now)) continue;
    (byTarget.get(e.targetId) ?? byTarget.set(e.targetId, []).get(e.targetId)!).push(e);
  }

  const results: DetectionResult[] = [];
  for (const [target, suspects] of byTarget) {
    if (suspects.length >= SYBIL.minNewEndorsersSameTarget) {
      results.push({
        flagged: true,
        flagType: 'sybil',
        involvedMemberIds: [target, ...suspects.map((s) => s.endorserId)],
        evidence: {
          target,
          suspectEndorsers: suspects.length,
          endorserIds: suspects.map((s) => s.endorserId),
        },
        action: { weightMultiplier: SYBIL.suspectWeight, penaltyPoints: 50 },
      });
    }
  }
  return results.length ? results : [noFlag('sybil')].filter((r) => r.flagged);
}
