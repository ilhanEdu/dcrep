/** Anti-gaming detection thresholds (server defaults, mostly per spec §11). */

import { SYBIL_SUSPECT_WEIGHT } from '@dcrep/shared';

export const REACTION_TRADING = {
  /** Mutual reactions between a pair within the window to flag. */
  minMutual: 5,
  windowHours: 72,
  /** Reaction weight after trading is detected. */
  reducedWeight: 0.1,
  /** Reactions exchanged within this many seconds count as "immediate". */
  immediateSeconds: 60,
  /** Rotating-ring detection: minimum members in a closed reaction loop. */
  ringMinNodes: 3,
  /** A reactor→author direction must reach this count to be a "strong" edge. */
  ringMinEdgeCount: 3,
} as const;

export const ENDORSEMENT_RING = {
  /** Minimum cycle length (number of nodes) to treat as a ring. */
  minCycleNodes: 3,
  /** Reciprocal endorsement within this many seconds is "immediate". */
  reciprocalSeconds: 300,
  cooldownDays: 30,
} as const;

export const SYBIL = {
  /** Accounts younger than this (days) are treated as suspect endorsers. */
  newAccountDays: 14,
  /** Weight applied to endorsements from new / zero-contribution accounts. */
  suspectWeight: SYBIL_SUSPECT_WEIGHT,
  /** Number of new accounts endorsing the same target to flag a ring. */
  minNewEndorsersSameTarget: 3,
} as const;

export const SPAM_BURST = {
  minMessages: 10,
  maxCharsPerMessage: 60,
  windowMinutes: 5,
  /** Repeated bursts before a penalty is applied. */
  repeatsBeforePenalty: 3,
  penaltyPoints: 15,
  cooldownHours: 2,
} as const;

export const CONTENT_DUPLICATION = {
  similarityThreshold: 0.8,
  windowDays: 7,
  penaltyPerInstance: 5,
} as const;

export const CHANNEL_FLOODING = {
  /** Each additional message in the same channel/24h keeps this fraction. */
  diminishingFactor: 0.6,
  /** Max messages per channel per day that earn full-ish credit. */
  dailyCapPerChannel: 20,
} as const;

export const MOD_ABUSE = {
  /** Same mod → same target endorsements within window to flag. */
  sameTargetCount: 3,
  windowDays: 7,
} as const;

export const FAKE_HELPFUL = {
  /** A help reply must clear length OR contain code/link/steps to score. */
  minLength: 150,
  /** If no reaction within this window, halve the credit. */
  noReactionHours: 48,
  halveFactor: 0.5,
} as const;
