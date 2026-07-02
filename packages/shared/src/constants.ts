/**
 * dcRep — shared default constants.
 *
 * These are the SERVER DEFAULTS. Admins can override most of them within
 * bounded ranges (see plan §13 Server Config). The scoring engine reads its
 * own scoring-specific constants from `@dcrep/scoring/constants`; this file
 * holds cross-cutting values (tiers, plans) shared by bot + web + db.
 */

import type { PlanLimits, Tier, TierDefinition } from './types.js';

// ─── Score bounds ────────────────────────────────────────────
export const SCORE_MIN = 0;
export const SCORE_MAX = 1000;
/** Base (0–100) is multiplied by this to reach the 0–1000 final scale. */
export const BASE_TO_SCORE = 10;

/**
 * Weight cap applied to an endorsement from a suspected sybil (new /
 * zero-contribution account). Single source of truth shared by the anti-gaming
 * detector and the score recompute (which applies it). See plan §11.
 */
export const SYBIL_SUSPECT_WEIGHT = 0.2;

// ─── Default tier ladder (configurable per server within bounds) ──
export const DEFAULT_TIERS: readonly TierDefinition[] = [
  { tier: 'observer', level: 0, label: 'Observer', minScore: 0, color: '#8b8d98' },
  { tier: 'contributor', level: 1, label: 'Contributor', minScore: 100, color: '#5b8def' },
  { tier: 'regular', level: 2, label: 'Regular', minScore: 250, color: '#3aa675' },
  { tier: 'trusted', level: 3, label: 'Trusted', minScore: 400, color: '#2bb3c0' },
  { tier: 'veteran', level: 4, label: 'Veteran', minScore: 550, color: '#a06bd4' },
  { tier: 'expert', level: 5, label: 'Expert', minScore: 720, color: '#e0913a' },
  // Base caps at 100 (→ score 1000), so even an elite contributor scoring ~90
  // across all four components lands near 900. Legend sits just below that so
  // the top tier is genuinely attainable rather than mathematically out of reach.
  { tier: 'legend', level: 6, label: 'Legend', minScore: 870, color: '#e0c64a' },
] as const;

export const TIER_BY_NAME: Record<Tier, TierDefinition> = Object.fromEntries(
  DEFAULT_TIERS.map((t) => [t.tier, t]),
) as Record<Tier, TierDefinition>;

// ─── Plans ───────────────────────────────────────────────────
export const PLAN_LIMITS: Record<string, PlanLimits> = {
  free: {
    plan: 'free',
    maxMembers: 500,
    customWeights: false,
    antiGamingDashboard: false,
    dataExport: false,
    prioritySupport: false,
    aiJudgePlatform: false,
    aiInsights: false,
    priceMonthlyUsd: 0,
  },
  community: {
    plan: 'community',
    maxMembers: 5_000,
    customWeights: true,
    antiGamingDashboard: true,
    dataExport: true,
    prioritySupport: false,
    aiJudgePlatform: true,
    aiInsights: false,
    priceMonthlyUsd: 19,
  },
  pro: {
    plan: 'pro',
    maxMembers: 50_000,
    customWeights: true,
    antiGamingDashboard: true,
    dataExport: true,
    prioritySupport: true,
    aiJudgePlatform: true,
    aiInsights: true,
    priceMonthlyUsd: 49,
  },
  enterprise: {
    plan: 'enterprise',
    maxMembers: null,
    customWeights: true,
    antiGamingDashboard: true,
    dataExport: true,
    prioritySupport: true,
    aiJudgePlatform: true,
    aiInsights: true,
    priceMonthlyUsd: 199,
  },
};

// ─── Discord ID format ───────────────────────────────────────
export const SNOWFLAKE_RE = /^\d{17,20}$/;

// ─── Data retention (days) ───────────────────────────────────
export const RETENTION = {
  inactiveAnonymizeDays: 90,
  postRemovalDeleteDays: 30,
  deletionRequestGraceDays: 30,
  scoreResetDelayHours: 24,
} as const;
