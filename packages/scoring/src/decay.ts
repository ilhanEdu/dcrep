/**
 * Score decay.
 *
 * After a grace period of inactivity, scores decay a configurable number of
 * points per day. Decay is paused during vacation mode and server-wide pauses,
 * and never drops a member below the floor of the highest tier they have held.
 */

import { clampScore, daysBetween } from '@dcrep/shared';
import type { TierDefinition } from '@dcrep/shared';
import { DECAY } from './constants.js';
import { tierForScore } from './tiers.js';

export interface DecayInput {
  currentScore: number;
  lastActiveAt: Date;
  now?: Date;
  /** Points per day; clamped to [perDayMin, perDayMax]. */
  perDay?: number;
  graceDays?: number;
  /** Pause decay (member on vacation, or server paused). */
  paused?: boolean;
  /** Highest tier the member has ever reached — its minScore is the floor. */
  highestTierEverHeld?: TierDefinition | null;
  ladder?: readonly TierDefinition[];
}

export interface DecayResult {
  newScore: number;
  decayApplied: number;
  daysInactive: number;
  floored: boolean;
}

export function applyDecay(input: DecayInput): DecayResult {
  const now = input.now ?? new Date();
  const graceDays = input.graceDays ?? DECAY.graceDays;
  const perDay = Math.min(
    DECAY.perDayMax,
    Math.max(DECAY.perDayMin, input.perDay ?? DECAY.perDayDefault),
  );

  const daysInactive = Math.max(0, daysBetween(now, input.lastActiveAt));

  if (input.paused || daysInactive <= graceDays) {
    return { newScore: input.currentScore, decayApplied: 0, daysInactive, floored: false };
  }

  const decayDays = daysInactive - graceDays;
  let target = input.currentScore - decayDays * perDay;

  // Tier-floor protection.
  let floored = false;
  if (DECAY.tierFloorProtection && input.highestTierEverHeld) {
    const floor = input.highestTierEverHeld.minScore;
    if (target < floor) {
      target = floor;
      floored = true;
    }
  }

  const newScore = clampScore(target);
  void tierForScore; // tier recomputation happens in composite; floor only needs minScore
  void input.ladder;
  return {
    newScore,
    decayApplied: input.currentScore - newScore,
    daysInactive,
    floored,
  };
}
