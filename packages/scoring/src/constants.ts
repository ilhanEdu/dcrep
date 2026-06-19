/**
 * dcRep — scoring engine constants (server defaults).
 *
 * Every value here is the default; admins may override most within bounded
 * ranges. The engine functions accept a partial `ScoringConfig` and merge it
 * over these defaults, so callers never mutate this object.
 */

import type { ChannelType, Tier } from '@dcrep/shared';

// ─── Composite weights (must sum to 1.0) ─────────────────────
export const COMPONENT_WEIGHTS = {
  Q: 0.35,
  V: 0.3,
  I: 0.2,
  C: 0.15,
} as const;

// ─── Quality (Q) ─────────────────────────────────────────────
export const QUALITY = {
  /** Messages shorter than this contribute little substance. */
  substanceThreshold: 80,
  /** Score (0–100) a bare, substanceless message can reach. */
  baseLowEffort: 8,
  /** Score (0–100) for a substantive message before structure bonuses. */
  baseSubstance: 45,
  /** Additive structure bonuses (capped by `maxStructureBonus`). */
  bonus: {
    codeBlock: 18,
    perLink: 6,
    maxLinks: 3,
    list: 8,
    steps: 12,
  },
  maxStructureBonus: 40,
  /** Length curve: full credit reached at this character count. */
  lengthFullCreditAt: 600,
  lengthBonusMax: 12,
  /** Channel-type multipliers applied to the per-message quality. */
  channelMultiplier: {
    general: 0.6,
    help: 1.25,
    showcase: 1.15,
    discussion: 1.0,
    resources: 1.2,
    announcements: 0.8,
    burst_allowed: 0.5,
    excluded: 0,
  } as Record<ChannelType, number>,
  /** Originality: duplicate within this window is voided for quality. */
  originalityWindowHours: 24,
  /** Low-effort patterns (configurable list). Matched case-insensitively. */
  lowEffortPatterns: [
    'gm',
    'gn',
    'first',
    'nice',
    '\\+1',
    'this',
    'lol',
    'based',
    'same',
    'real',
    'fr+',
    'w',
    'ser',
    'wen',
    'wen moon',
    'any updates\\??',
    'agreed',
    '👍',
    '👀',
  ],
} as const;

// ─── Validation (V) ──────────────────────────────────────────
export const VALIDATION = {
  /** Reaction weight by reactor tier (Observer → Legend). */
  reactionWeightByTier: {
    observer: 0.2,
    contributor: 0.5,
    regular: 0.8,
    trusted: 1.1,
    veteran: 1.4,
    expert: 1.7,
    legend: 2.0,
  } as Record<Tier, number>,
  /** Peer endorsement weight by endorser tier (Observer → Legend). */
  endorsementWeightByTier: {
    observer: 0.0,
    contributor: 0.5,
    regular: 1.0,
    trusted: 1.5,
    veteran: 2.0,
    expert: 2.25,
    legend: 2.5,
  } as Record<Tier, number>,
  /** Flat raw-points bonus for a mod "High Value" endorsement. */
  modHighValueBonus: 50,
  /** "Sparked discussion": >= this many distinct repliers. */
  sparkedDiscussionRepliers: 3,
  sparkedDiscussionBonus: 8,
  /** Thread reach: >= this many replies. */
  threadReachReplies: 10,
  threadReachBonus: 10,
  /** Per-member endorsement cap within the rolling window. */
  endorsementCapPerMember: 5,
  endorsementCapWindowHours: 24,
  /** Raw validation points that map to a Q-equivalent score of 100. */
  saturationPoints: 120,
} as const;

// ─── Impact (I) ──────────────────────────────────────────────
export const IMPACT = {
  /** Bookmark counts once this many distinct members save a message. */
  bookmarkMinMembers: 2,
  bookmarkPoints: 6,
  /** Each later message that references this one. */
  replyReferencePoints: 4,
  /** Credit for an answer that marks a help thread solved. */
  solvedThreadPoints: 25,
  /** Cross-reference from another channel. */
  crossReferencePoints: 5,
  /** Longevity: still being engaged with after N days. */
  longevityDays: 7,
  longevityPoints: 8,
  saturationPoints: 100,
} as const;

// ─── Consistency (C) ─────────────────────────────────────────
export const CONSISTENCY = {
  windowDays: 30,
  /** Minimum quality contribution in a day to set the daily flag. */
  dailyQualityThreshold: 40,
  /** Score per active day before streak bonuses (0–100 scale baseline). */
  perActiveDayBase: 100 / 30,
  /** Streak bonus tiers: { minStreak, bonus }. */
  streakBonuses: [
    { minStreak: 7, bonus: 8 },
    { minStreak: 14, bonus: 15 },
    { minStreak: 30, bonus: 25 },
  ],
  /** A single missed day does not break a streak if surrounded by activity. */
  recoveryGraceDays: 1,
} as const;

// ─── Penalties (raw points subtracted from final 0–1000 score) ──
export const PENALTY_AMOUNTS = {
  spam_burst: 15,
  duplicate: 5,
  reaction_trading: 20,
  endorsement_ring: 30,
  sybil: 50,
  channel_flooding: 5,
  mod_manual: 0, // amount supplied by the moderator
} as const;

/** Which penalties are automatically reversible (e.g. on appeal). */
export const PENALTY_REVERSIBLE = {
  spam_burst: true,
  duplicate: true,
  reaction_trading: true,
  endorsement_ring: true,
  sybil: false,
  channel_flooding: true,
  mod_manual: true,
} as const;

// ─── Decay ───────────────────────────────────────────────────
export const DECAY = {
  graceDays: 14,
  perDayDefault: 2,
  perDayMin: 1,
  perDayMax: 5,
  /** Decay never drops a member below the floor of their highest tier held. */
  tierFloorProtection: true,
} as const;

// ─── Merged config type ──────────────────────────────────────
export interface ScoringConfig {
  weights: typeof COMPONENT_WEIGHTS;
  quality: typeof QUALITY;
  validation: typeof VALIDATION;
  impact: typeof IMPACT;
  consistency: typeof CONSISTENCY;
  decayPerDay: number;
}

export const DEFAULT_CONFIG: ScoringConfig = {
  weights: COMPONENT_WEIGHTS,
  quality: QUALITY,
  validation: VALIDATION,
  impact: IMPACT,
  consistency: CONSISTENCY,
  decayPerDay: DECAY.perDayDefault,
};
