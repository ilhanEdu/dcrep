/**
 * Tier system — 7 tiers (Observer → Legend), configurable thresholds.
 */

import { DEFAULT_TIERS } from '@dcrep/shared';
import type { Tier, TierDefinition } from '@dcrep/shared';

/** Resolve the tier for a final score (0–1000) against a tier ladder. */
export function tierForScore(
  score: number,
  ladder: readonly TierDefinition[] = DEFAULT_TIERS,
): TierDefinition {
  // Ladder is ascending; pick the highest tier whose threshold is met.
  let current = ladder[0]!;
  for (const def of ladder) {
    if (score >= def.minScore) current = def;
    else break;
  }
  return current;
}

/** Points needed to reach the next tier, and which tier that is (null at top). */
export function nextTier(
  score: number,
  ladder: readonly TierDefinition[] = DEFAULT_TIERS,
): { next: TierDefinition | null; pointsTo: number } {
  for (const def of ladder) {
    if (def.minScore > score) {
      return { next: def, pointsTo: def.minScore - score };
    }
  }
  return { next: null, pointsTo: 0 };
}

/**
 * Validate a custom ladder: 7 ascending, strictly increasing thresholds, the
 * first starting at 0. Returns the ladder or throws.
 */
export function validateLadder(ladder: TierDefinition[]): TierDefinition[] {
  if (ladder.length !== 7) throw new Error('Tier ladder must have exactly 7 tiers');
  if (ladder[0]!.minScore !== 0) throw new Error('Lowest tier must start at score 0');
  for (let i = 1; i < ladder.length; i++) {
    if (ladder[i]!.minScore <= ladder[i - 1]!.minScore) {
      throw new Error('Tier thresholds must be strictly increasing');
    }
  }
  return ladder;
}

/**
 * Build a server's custom tier ladder from stored `tier_configs` rows.
 *
 * Labels/colors/levels always come from `DEFAULT_TIERS`; admins only control
 * the thresholds. Returns `null` — so callers fall back to the defaults — when
 * the overrides are incomplete or fail `validateLadder`, because a half-applied
 * ladder would silently mis-tier every member in the server.
 */
export function buildLadder(
  overrides: readonly { tierNumber: number; minScore: number }[],
): readonly TierDefinition[] | null {
  if (overrides.length !== DEFAULT_TIERS.length) return null;

  const byLevel = new Map(overrides.map((o) => [o.tierNumber, o.minScore]));
  const ladder: TierDefinition[] = [];
  for (const def of DEFAULT_TIERS) {
    const minScore = byLevel.get(def.level);
    if (minScore === undefined || !Number.isFinite(minScore)) return null;
    ladder.push({ ...def, minScore: Math.round(minScore) });
  }

  try {
    return validateLadder(ladder);
  } catch {
    return null;
  }
}

export const tierLevel = (tier: Tier): number =>
  DEFAULT_TIERS.find((t) => t.tier === tier)?.level ?? 0;
