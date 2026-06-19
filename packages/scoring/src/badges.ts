/**
 * Badge engine — 8 one-time achievement badges. `evaluateBadges` returns the
 * badges newly earned given the member's stats and the badges they already hold.
 */

import type { Badge, Tier } from '@dcrep/shared';
import { tierLevel } from './tiers.js';

export interface BadgeStats {
  scoredContributions: number;
  solvedThreads: number;
  /** Tier currently held. */
  tier: Tier;
  /** Cumulative days held at Veteran tier or above. */
  daysAtTopTier: number;
  longestStreak: number;
  distinctEndorsers: number;
  sparkedDiscussions: number;
  highImpactResources: number;
  /** True if member returned to top tier after a decay/penalty drop. */
  recoveredToTopTier: boolean;
}

const TOP_TIER_LEVEL = tierLevel('veteran');

const RULES: Record<Badge, (s: BadgeStats) => boolean> = {
  first_blood: (s) => s.scoredContributions >= 1,
  problem_solver: (s) => s.solvedThreads >= 25,
  community_pillar: (s) => s.daysAtTopTier >= 90,
  streak_master: (s) => s.longestStreak >= 30,
  highly_endorsed: (s) => s.distinctEndorsers >= 25,
  thread_starter: (s) => s.sparkedDiscussions >= 20,
  knowledge_base: (s) => s.highImpactResources >= 15,
  comeback: (s) => s.recoveredToTopTier && tierLevel(s.tier) >= TOP_TIER_LEVEL,
};

/** Badges newly earned this evaluation (excludes ones already held). */
export function evaluateBadges(stats: BadgeStats, alreadyHeld: Badge[] = []): Badge[] {
  const held = new Set(alreadyHeld);
  const earned: Badge[] = [];
  for (const badge of Object.keys(RULES) as Badge[]) {
    if (held.has(badge)) continue;
    if (RULES[badge](stats)) earned.push(badge);
  }
  return earned;
}
