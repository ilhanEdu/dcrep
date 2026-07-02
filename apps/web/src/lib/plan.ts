/**
 * Plan enforcement (§6.7 / A2).
 *
 * Gating is controlled by the BILLING_ENABLED env flag. While it's unset/false
 * (the default), every feature is unlocked and member caps are ignored — i.e.
 * the product is free for everyone. Flip BILLING_ENABLED=true to enforce the
 * PLAN_LIMITS tied to each server's subscription.
 */

import { PLAN_LIMITS } from '@dcrep/shared';
import type { Plan, PlanLimits } from '@dcrep/shared';
import { db, getSubscription, serverMemberCount } from '@dcrep/db';

export function billingEnabled(): boolean {
  return process.env.BILLING_ENABLED === 'true';
}

/** "Everything unlocked" limits used when billing is disabled. */
const UNLIMITED: PlanLimits = {
  plan: 'enterprise',
  maxMembers: null,
  customWeights: true,
  antiGamingDashboard: true,
  dataExport: true,
  prioritySupport: true,
  aiJudgePlatform: true,
  aiInsights: true,
  priceMonthlyUsd: 0,
};

export type PlanFeature =
  | 'customWeights'
  | 'antiGamingDashboard'
  | 'dataExport'
  | 'aiJudgePlatform'
  | 'aiInsights';

export interface PlanContext {
  plan: Plan;
  limits: PlanLimits;
  enforced: boolean;
}

export async function getPlanContext(serverId: string): Promise<PlanContext> {
  if (!billingEnabled()) return { plan: 'free', limits: UNLIMITED, enforced: false };
  const sub = await getSubscription(db, serverId);
  // Enforce expiry in real time: a paid plan whose period has lapsed is treated
  // as free immediately, regardless of when the daily downgrade worker next runs.
  const expired = sub.currentPeriodEnd ? sub.currentPeriodEnd.getTime() < Date.now() : false;
  const plan = expired ? 'free' : sub.plan;
  return { plan, limits: PLAN_LIMITS[plan] ?? PLAN_LIMITS.free!, enforced: true };
}

/** Whether a server's plan includes a feature (always true when billing is off). */
export async function hasFeature(serverId: string, feature: PlanFeature): Promise<boolean> {
  const { limits } = await getPlanContext(serverId);
  return Boolean(limits[feature]);
}

export interface MemberCapStatus {
  over: boolean;
  count: number;
  cap: number | null;
  plan: Plan;
}

/** Whether a server has exceeded its plan's member cap (soft check for upgrade nags). */
export async function memberCapStatus(serverId: string): Promise<MemberCapStatus> {
  const ctx = await getPlanContext(serverId);
  if (!ctx.enforced || ctx.limits.maxMembers == null)
    return { over: false, count: 0, cap: ctx.limits.maxMembers, plan: ctx.plan };
  const count = await serverMemberCount(db, serverId);
  return { over: count > ctx.limits.maxMembers, count, cap: ctx.limits.maxMembers, plan: ctx.plan };
}
