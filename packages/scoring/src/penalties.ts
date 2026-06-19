/**
 * Penalty system — raw points subtracted from the final 0–1000 score.
 */

import type { PenaltyType } from '@dcrep/shared';
import { PENALTY_AMOUNTS, PENALTY_REVERSIBLE } from './constants.js';

export interface Penalty {
  type: PenaltyType;
  /** Positive magnitude of the penalty in final-score points. */
  amount: number;
  reason: string;
  isReversible: boolean;
  reversed: boolean;
}

export interface PenaltyInput {
  type: PenaltyType;
  reason?: string;
  /** Required for `mod_manual`; ignored otherwise (uses default amount). */
  amount?: number;
}

/** Build a penalty record with the correct default amount + reversibility. */
export function createPenalty(input: PenaltyInput): Penalty {
  const defaultAmount = PENALTY_AMOUNTS[input.type];
  const amount =
    input.type === 'mod_manual' ? Math.abs(input.amount ?? 0) : defaultAmount;
  return {
    type: input.type,
    amount,
    reason: input.reason ?? input.type,
    isReversible: PENALTY_REVERSIBLE[input.type],
    reversed: false,
  };
}

/** Total active (non-reversed) penalty points. */
export function totalPenalties(penalties: Penalty[]): number {
  return penalties
    .filter((p) => !p.reversed)
    .reduce((sum, p) => sum + p.amount, 0);
}
