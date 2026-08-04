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

/**
 * Component weights as fractions that sum to 1.0.
 *
 * Deliberately a widened interface rather than `typeof COMPONENT_WEIGHTS`:
 * the const object infers literal types (`0.35`, `0.3`, …), which made the
 * `weights` parameter impossible to call with anything but the defaults.
 */
export interface ComponentWeights {
  Q: number;
  V: number;
  I: number;
  C: number;
}

/** Percentage points the four admin-facing weights must add up to. */
const WEIGHT_TOTAL = 100;

/**
 * Convert admin-supplied weights into engine weights.
 *
 * The admin UI stores integers that sum to 100 (`{Q:35,V:30,I:20,C:15}`) while
 * the engine multiplies by fractions summing to 1.0. Returns `null` — never a
 * partially-valid object — when the input is malformed, so callers fall back to
 * the defaults explicitly rather than silently scoring against garbage.
 */
export function normalizeWeights(raw: unknown): ComponentWeights | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;

  const parts: ComponentWeights = { Q: 0, V: 0, I: 0, C: 0 };
  for (const key of ['Q', 'V', 'I', 'C'] as const) {
    const n = Number(r[key]);
    if (!Number.isFinite(n) || n < 0 || n > WEIGHT_TOTAL) return null;
    parts[key] = n;
  }

  const sum = parts.Q + parts.V + parts.I + parts.C;
  // Tolerate float dust from a JSON round-trip, but nothing meaningful.
  if (Math.abs(sum - WEIGHT_TOTAL) > 0.01) return null;

  return {
    Q: parts.Q / WEIGHT_TOTAL,
    V: parts.V / WEIGHT_TOTAL,
    I: parts.I / WEIGHT_TOTAL,
    C: parts.C / WEIGHT_TOTAL,
  };
}

export function computeBase(
  c: ComponentScores,
  weights: ComponentWeights = COMPONENT_WEIGHTS,
): number {
  const base =
    c.Q * weights.Q + c.V * weights.V + c.I * weights.I + c.C * weights.C;
  return round(base);
}

export function computeComposite(
  components: ComponentScores,
  penaltyPoints = 0,
  ladder?: readonly TierDefinition[],
  weights: ComponentWeights = COMPONENT_WEIGHTS,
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
