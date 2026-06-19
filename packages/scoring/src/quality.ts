/**
 * Quality component (Q) — 35% of the base score.
 *
 * Two layers:
 *  1. `scoreContributionQuality` — per-message quality, 0–100. Stored on each
 *     Contribution Object and consumed by Validation/Impact/Consistency.
 *  2. `aggregateQuality` — member-level Q (0–100) over a window of contributions.
 */

import { clamp, mean, round } from '@dcrep/shared';
import type { ChannelType, ContributionFeatures } from '@dcrep/shared';
import { QUALITY } from './constants.js';

export interface QualityInput {
  features: ContributionFeatures;
  channelType: ChannelType;
  /** Raw text — used only for low-effort pattern matching. */
  content: string;
  /** True if this content hash already appeared in the originality window. */
  isDuplicate?: boolean;
}

const lowEffortRegex = new RegExp(
  `^(?:${QUALITY.lowEffortPatterns.join('|')})$`,
  'iu',
);

/** True if the message is a bare low-effort utterance ("gm", "+1", "lol"). */
export function isLowEffort(content: string, features: ContributionFeatures): boolean {
  const trimmed = content.trim();
  if (features.hasCodeBlock || features.linkCount > 0) return false;
  if (trimmed.length >= QUALITY.substanceThreshold) return false;
  // Whole-message match, or a very short message made of stacked low-effort tokens.
  if (lowEffortRegex.test(trimmed)) return true;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every((t) => lowEffortRegex.test(t));
}

/**
 * Score a single contribution's intrinsic quality, 0–100.
 * Deterministic: same input → same output.
 */
export function scoreContributionQuality(input: QualityInput): number {
  const { features, channelType, content } = input;
  const q = QUALITY;

  const multiplier = q.channelMultiplier[channelType] ?? 1;
  if (multiplier === 0) return 0; // excluded channel
  if (input.isDuplicate) return 0; // originality void

  if (isLowEffort(content, features)) {
    return clamp(q.baseLowEffort * multiplier, 0, 100);
  }

  const substantive = features.length >= q.substanceThreshold;
  let raw = substantive ? q.baseSubstance : q.baseLowEffort + 6;

  // Structure bonuses (capped).
  let structure = 0;
  if (features.hasCodeBlock) structure += q.bonus.codeBlock;
  structure += Math.min(features.linkCount, q.bonus.maxLinks) * q.bonus.perLink;
  if (features.hasList) structure += q.bonus.list;
  if (features.hasSteps) structure += q.bonus.steps;
  raw += Math.min(structure, q.maxStructureBonus);

  // Length curve (diminishing) up to lengthFullCreditAt.
  const lengthRatio = clamp(features.length / q.lengthFullCreditAt, 0, 1);
  raw += lengthRatio * q.lengthBonusMax;

  // Thread replies that thoughtfully engage are worth slightly more.
  if (features.isThreadReply && substantive) raw += 4;

  return round(clamp(raw * multiplier, 0, 100));
}

/**
 * Member-level Q (0–100) from their scored contributions in the window.
 *
 * Blends *sustained* quality (mean) with the member's *best* work, so a few
 * standout posts lift Q without letting a single great post dominate. Volume
 * applies mild diminishing-returns saturation so 30 good posts > 1 good post.
 */
export function aggregateQuality(contributionQualities: number[]): number {
  const scored = contributionQualities.filter((q) => q > 0);
  if (scored.length === 0) return 0;

  const avg = mean(scored);
  const best = Math.max(...scored);
  const top5 = mean([...scored].sort((a, b) => b - a).slice(0, 5));

  // 60% sustained average, 40% top-5 average — rewards consistency + peaks.
  const blended = avg * 0.6 + top5 * 0.4;

  // Volume saturation: ~full credit by ~12 quality contributions.
  const volumeFactor = 1 - Math.exp(-scored.length / 6);

  void best;
  return round(clamp(blended * volumeFactor, 0, 100));
}
