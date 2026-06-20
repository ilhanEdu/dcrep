/**
 * Minimal Stripe Checkout integration via the REST API (no SDK dependency).
 * Uses inline `price_data` so it works without pre-created products/prices —
 * good enough for self-serve subscriptions in test or live mode. Webhook-driven
 * subscription persistence is wired in Phase 6.6.
 */

import { PLAN_LIMITS } from '@dcrep/shared';
import type { Plan } from '@dcrep/shared';

const STRIPE_API = 'https://api.stripe.com/v1';

export function stripeConfigured(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}

/** Build a x-www-form-urlencoded body from a nested params object. */
function encode(params: Record<string, string | number>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

export interface CheckoutResult {
  url?: string;
  error?: string;
}

export async function createCheckoutSession(
  plan: Exclude<Plan, 'free'>,
  serverId: string,
  origin: string,
): Promise<CheckoutResult> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return { error: 'Billing is not configured (missing STRIPE_SECRET_KEY).' };

  const limits = PLAN_LIMITS[plan];
  if (!limits || limits.priceMonthlyUsd === 0) return { error: 'Invalid plan.' };

  const body = encode({
    mode: 'subscription',
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][unit_amount]': limits.priceMonthlyUsd * 100,
    'line_items[0][price_data][product_data][name]': `dcRep ${plan[0]!.toUpperCase()}${plan.slice(1)}`,
    'subscription_data[metadata][serverId]': serverId,
    'subscription_data[metadata][plan]': plan,
    'metadata[serverId]': serverId,
    'metadata[plan]': plan,
    success_url: `${origin}/dashboard/${serverId}/admin/billing?status=success`,
    cancel_url: `${origin}/dashboard/${serverId}/admin/billing?status=cancelled`,
  });

  const res = await fetch(`${STRIPE_API}/checkout/sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!res.ok) {
    const detail = await res.text();
    return { error: `Stripe error (${res.status}): ${detail.slice(0, 200)}` };
  }
  const data = (await res.json()) as { url?: string };
  return { url: data.url };
}
