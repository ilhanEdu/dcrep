/**
 * Server-side plan-card data derived from the shared PLAN_LIMITS. Kept out of
 * client components so `@dcrep/shared` (and its Node built-ins) never reach the
 * browser bundle.
 */

import { PLAN_LIMITS } from '@dcrep/shared';
import type { Plan } from '@dcrep/shared';
import type { PlanCard } from '@/components/PlanCards';

const ORDER: Plan[] = ['free', 'community', 'pro', 'enterprise'];

export function planCardData(): PlanCard[] {
  return ORDER.map((plan) => {
    const l = PLAN_LIMITS[plan]!;
    return {
      plan,
      priceMonthlyUsd: l.priceMonthlyUsd,
      highlight: plan === 'pro',
      features: [
        l.maxMembers ? `Up to ${l.maxMembers.toLocaleString()} members` : 'Unlimited members',
        l.aiJudgePlatform
          ? '🧠 AI quality judge included'
          : '🧠 AI judge with your own API key (free tiers work)',
        ...(l.aiInsights ? ['✨ AI member insights for mods'] : []),
        l.customWeights ? 'Custom scoring weights' : 'Default scoring weights',
        l.antiGamingDashboard ? 'Anti-gaming dashboard' : 'Core anti-gaming',
        l.dataExport ? 'Data export (airdrop / whitelist ready)' : 'No data export',
        l.prioritySupport ? 'Priority support' : 'Community support',
      ],
    };
  });
}
