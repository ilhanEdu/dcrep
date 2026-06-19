/**
 * Composite score.
 *
 *   Base (0–100)  = Q*0.35 + V*0.30 + I*0.20 + C*0.15
 *   Final (0–1000)= clamp( Base*10 − penalties , 0, 1000 )
 *
 * (The ×10 step mirrors the product UI: "Base → ×10 = score".)
 */

import { BASE_TO_SCORE, clampScore, round } from '@dcrep/shared';
import type { ComponentScores, CompositeResult, TierDefinition } from '@dcrep/shared';
import { COMPONENT_WEIGHTS } from './constants.js';
import { tierForScore } from './tiers.js';

export function computeBase(
  c: ComponentScores,
  weights = COMPONENT_WEIGHTS,
): number {
  const base =
    c.Q * weights.Q + c.V * weights.V + c.I * weights.I + c.C * weights.C;
  return round(base);
}

export function computeComposite(
  components: ComponentScores,
  penaltyPoints = 0,
  ladder?: readonly TierDefinition[],
  weights = COMPONENT_WEIGHTS,
): CompositeResult {
  const base = computeBase(components, weights);
  const score = clampScore(base * BASE_TO_SCORE - penaltyPoints);
  const tier = tierForScore(score, ladder).tier;
  return {
    ...components,
    base,
    penalties: penaltyPoints,
    score,
    tier,
  };
}
