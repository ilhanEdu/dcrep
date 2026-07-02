/**
 * dcRep — shared domain types.
 * Single source of truth for enums and shapes used across the bot, web app,
 * scoring engine, anti-gaming engine, and database layer.
 */

// ─── Tiers ───────────────────────────────────────────────────
// 7-tier ladder (ascending). Order matters: index == tier number.
export const TIERS = [
  'observer',
  'contributor',
  'regular',
  'trusted',
  'veteran',
  'expert',
  'legend',
] as const;
export type Tier = (typeof TIERS)[number];

export interface TierDefinition {
  tier: Tier;
  /** 0-based ladder index (0 = Observer … 6 = Legend). */
  level: number;
  label: string;
  /** Minimum final score (0–1000) required to hold this tier. */
  minScore: number;
  /** Hex color used in profile/leaderboard UI. */
  color: string;
}

// ─── Score components ────────────────────────────────────────
export type ScoreComponent = 'Q' | 'V' | 'I' | 'C' | 'penalty' | 'decay';

export interface ComponentScores {
  /** Quality, 0–100. */
  Q: number;
  /** Validation, 0–100. */
  V: number;
  /** Impact, 0–100. */
  I: number;
  /** Consistency, 0–100. */
  C: number;
}

export interface CompositeResult extends ComponentScores {
  /** Weighted base, 0–100. */
  base: number;
  /** Sum of active penalties applied (positive number subtracted from base*10). */
  penalties: number;
  /** Final score, clamped 0–1000. */
  score: number;
  tier: Tier;
}

// ─── Contributions ───────────────────────────────────────────
export type ContributionType =
  | 'message'
  | 'thread_reply'
  | 'help_answer'
  | 'guide'
  | 'code_share'
  | 'resource';

export type ChannelType =
  | 'general' // social / off-topic — low scoring profile
  | 'help' // Q&A / support — high value for answers
  | 'showcase' // sharing builds / work
  | 'discussion' // topical discussion
  | 'resources' // links / references
  | 'announcements' // read-mostly
  | 'burst_allowed' // exempt from spam-burst penalties
  | 'excluded'; // never scored

export interface ContributionFeatures {
  length: number;
  hasCodeBlock: boolean;
  linkCount: number;
  hasList: boolean;
  hasSteps: boolean;
  mentionsCount: number;
  isThreadReply: boolean;
  isQuestion: boolean;
  /** Number of distinct members who replied in the resulting thread. */
  distinctRepliers?: number;
  /** Total replies in the resulting thread. */
  threadReplies?: number;
}

// ─── Penalties ───────────────────────────────────────────────
export type PenaltyType =
  | 'spam_burst'
  | 'duplicate'
  | 'reaction_trading'
  | 'endorsement_ring'
  | 'sybil'
  | 'channel_flooding'
  | 'mod_manual';

// ─── Anti-gaming flags ───────────────────────────────────────
export type FlagType =
  | 'reaction_trading'
  | 'endorsement_ring'
  | 'sybil'
  | 'spam_burst'
  | 'content_duplication'
  | 'channel_flooding'
  | 'mod_abuse'
  | 'fake_helpful';

export type FlagStatus = 'pending' | 'confirmed' | 'dismissed';

export interface AntiGamingFlag {
  flagType: FlagType;
  involvedMemberIds: string[];
  evidence: Record<string, unknown>;
  status: FlagStatus;
}

// ─── Archetypes ──────────────────────────────────────────────
export const ARCHETYPES = [
  'helper',
  'researcher',
  'builder',
  'curator',
  'mentor',
  'connector',
  'anchor',
] as const;
export type Archetype = (typeof ARCHETYPES)[number];

export interface ArchetypeResult {
  primary: Archetype;
  secondary: Archetype[];
}

// ─── Badges ──────────────────────────────────────────────────
export const BADGES = [
  'first_blood', // first scored contribution
  'problem_solver', // N solved help threads
  'community_pillar', // sustained top-tier standing
  'streak_master', // long consistency streak
  'highly_endorsed', // many distinct endorsers
  'thread_starter', // sparked many discussions
  'knowledge_base', // many high-impact resources
  'comeback', // recovered from decay/penalty to top tier
] as const;
export type Badge = (typeof BADGES)[number];

// ─── Endorsements / reactions ────────────────────────────────
export type EndorsementType = 'peer' | 'mod_high_value';

export interface Reaction {
  reactorTier: Tier;
  emoji: string;
  weight: number;
  isTradingFlagged: boolean;
}

export interface Endorsement {
  endorserTier: Tier;
  type: EndorsementType;
  weight: number;
  voided: boolean;
}

// ─── Billing ─────────────────────────────────────────────────
export const PLANS = ['free', 'community', 'pro', 'enterprise'] as const;
export type Plan = (typeof PLANS)[number];

export interface PlanLimits {
  plan: Plan;
  /** Max tracked members; null = unlimited. */
  maxMembers: number | null;
  customWeights: boolean;
  antiGamingDashboard: boolean;
  dataExport: boolean;
  prioritySupport: boolean;
  /** AI quality judge on dcRep's platform key. BYOK judging is free on EVERY plan. */
  aiJudgePlatform: boolean;
  /** AI member insights (mod briefings). */
  aiInsights: boolean;
  priceMonthlyUsd: number;
}
