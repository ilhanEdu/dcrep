/**
 * Promo-code evaluation for crypto checkout. Validates state (active, time
 * window, usage caps, user binding, plan restriction) and computes the effect:
 * a price discount (percent / fixed) or bonus access days (free_days).
 */

import { db, getPromoByCode, countUserPromoRedemptions } from '@dcrep/db';
import type { PromoCode } from '@dcrep/db';
import type { Plan } from '@dcrep/shared';

export interface PromoEffect {
  ok: boolean;
  error?: string;
  promo?: PromoCode;
  /** USD cents to subtract from the price. */
  discountCents: number;
  /** Extra free days to add to the access period. */
  bonusDays: number;
}

const FAIL = (error: string): PromoEffect => ({ ok: false, error, discountCents: 0, bonusDays: 0 });

export async function evaluatePromo(
  code: string,
  plan: Plan,
  discordUserId: string,
  basePriceCents: number,
): Promise<PromoEffect> {
  const promo = await getPromoByCode(db, code);
  if (!promo) return FAIL('Promo code not found.');
  if (!promo.active) return FAIL('This promo code is disabled.');

  const now = Date.now();
  if (promo.startsAt && now < promo.startsAt.getTime())
    return FAIL(`This promo code starts ${promo.startsAt.toLocaleString()}.`);
  if (promo.expiresAt && now > promo.expiresAt.getTime()) return FAIL('This promo code has expired.');

  if (promo.boundDiscordId && promo.boundDiscordId !== discordUserId)
    return FAIL('This promo code is not valid for your account.');

  if (promo.planRestriction && promo.planRestriction !== plan)
    return FAIL(`This promo code only applies to the ${promo.planRestriction} plan.`);

  if (promo.maxRedemptions != null && promo.redemptionCount >= promo.maxRedemptions)
    return FAIL('This promo code has reached its usage limit.');

  if (promo.perUserLimit > 0) {
    const used = await countUserPromoRedemptions(db, promo.id, discordUserId);
    if (used >= promo.perUserLimit) return FAIL('You have already used this promo code.');
  }

  let discountCents = 0;
  let bonusDays = 0;
  if (promo.kind === 'percent') {
    discountCents = Math.floor((basePriceCents * promo.value) / 100);
  } else if (promo.kind === 'fixed') {
    discountCents = Math.min(promo.value, basePriceCents);
  } else if (promo.kind === 'free_days') {
    bonusDays = promo.value;
  }
  // Never let a discount drop the price below zero.
  discountCents = Math.max(0, Math.min(discountCents, basePriceCents));

  return { ok: true, promo, discountCents, bonusDays };
}
