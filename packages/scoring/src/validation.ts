/**
 * Validation component (V) — 30% of the base score.
 *
 * Measures how much *the community* affirms a member's contributions:
 * tier-weighted reactions, tier-weighted peer endorsements, mod "High Value"
 * endorsements, plus discussion/reach bonuses. Endorsements are capped per
 * endorser within a rolling window (applied upstream; see `capEndorsements`).
 */

import { clamp, round } from '@dcrep/shared';
import type { Tier } from '@dcrep/shared';
import { VALIDATION } from './constants.js';

export interface ValidationSignals {
  /** Reactor tiers for every counted reaction on the member's contributions. */
  reactionTiers: Tier[];
  /** Per-reaction weight overrides (e.g. trading-flagged → 0.1). Aligns by index. */
  reactionWeightOverrides?: (number | null)[];
  /** Endorser tiers for counted peer endorsements (already capped/deduped). */
  peerEndorserTiers: Tier[];
  /** Per-endorsement weight overrides (e.g. sybil-flagged → 0.2). Aligns by index. */
  peerEndorserWeightOverrides?: (number | null)[];
  /** Count of mod "High Value" endorsements received. */
  modHighValueCount: number;
  /** Contributions that sparked discussion (>= N distinct repliers). */
  sparkedDiscussionCount: number;
  /** Contributions that reached thread-reach threshold. */
  threadReachCount: number;
}

/** Raw validation points before saturation into 0–100. */
export function rawValidationPoints(s: ValidationSignals): number {
  const v = VALIDATION;
  let points = 0;

  s.reactionTiers.forEach((tier, i) => {
    const override = s.reactionWeightOverrides?.[i];
    points += override ?? v.reactionWeightByTier[tier] ?? 0;
  });

  s.peerEndorserTiers.forEach((tier, i) => {
    const override = s.peerEndorserWeightOverrides?.[i];
    points += override ?? v.endorsementWeightByTier[tier] ?? 0;
  });

  points += s.modHighValueCount * v.modHighValueBonus;
  points += s.sparkedDiscussionCount * v.sparkedDiscussionBonus;
  points += s.threadReachCount * v.threadReachBonus;

  return round(points);
}

/** Member-level V (0–100). */
export function aggregateValidation(s: ValidationSignals): number {
  const points = rawValidationPoints(s);
  // Smooth saturation toward 100 as points approach saturationPoints.
  const score = 100 * (1 - Math.exp(-points / VALIDATION.saturationPoints));
  return round(clamp(score, 0, 100));
}

/**
 * Enforce the per-endorser cap (default 5 / 24h). Given endorsement events with
 * an endorser id + timestamp, returns the subset that counts toward V.
 */
export function capEndorsements<T extends { endorserId: string; at: Date }>(
  endorsements: T[],
  now: Date = new Date(),
  capPerMember = VALIDATION.endorsementCapPerMember,
  windowHours = VALIDATION.endorsementCapWindowHours,
): T[] {
  const windowMs = windowHours * 3_600_000;
  const counts = new Map<string, number>();
  const kept: T[] = [];
  // Oldest first so the earliest endorsements within the window are the ones kept.
  for (const e of [...endorsements].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (now.getTime() - e.at.getTime() > windowMs) {
      kept.push(e); // outside window — not subject to the rolling cap
      continue;
    }
    const used = counts.get(e.endorserId) ?? 0;
    if (used >= capPerMember) continue;
    counts.set(e.endorserId, used + 1);
    kept.push(e);
  }
  return kept;
}
