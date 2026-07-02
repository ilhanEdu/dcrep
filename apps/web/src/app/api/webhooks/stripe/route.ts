/**
 * Stripe webhook (§6.6 / A1) — persists subscription state after Checkout and
 * on subscription updates/cancellations. Verifies the signature manually
 * (HMAC-SHA256) so we don't need the Stripe SDK.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { Plan } from '@dcrep/shared';
import { db, serverIdByStripeCustomer, trackFunnelEvent, upsertSubscription } from '@dcrep/db';
import { captureError } from '@/lib/observability';

export const runtime = 'nodejs';

/** Reject events whose signed timestamp is too old — blocks webhook replay. */
const TIMESTAMP_TOLERANCE_S = 300;

function verify(rawBody: string, sigHeader: string | null, secret: string): boolean {
  if (!sigHeader) return false;
  const parts = Object.fromEntries(sigHeader.split(',').map((p) => p.split('=') as [string, string]));
  const timestamp = parts['t'];
  const signature = parts['v1'];
  if (!timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > TIMESTAMP_TOLERANCE_S) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

function planStatus(stripeStatus: string): string {
  // Map Stripe subscription status onto our subscription_status enum.
  const allowed = ['active', 'trialing', 'past_due', 'canceled', 'incomplete'];
  return allowed.includes(stripeStatus) ? stripeStatus : 'incomplete';
}

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });

  const raw = await req.text();
  if (!verify(raw, req.headers.get('stripe-signature'), secret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const event = JSON.parse(raw) as { type: string; data: { object: Record<string, unknown> } };
  const obj = event.data.object;

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const meta = (obj.metadata as Record<string, string>) ?? {};
        if (meta.serverId && meta.plan) {
          await upsertSubscription(db, {
            serverId: meta.serverId,
            plan: meta.plan as Plan,
            status: 'active',
            stripeCustomerId: (obj.customer as string) ?? null,
            stripeSubscriptionId: (obj.subscription as string) ?? null,
            // Bounded fallback so a plan can't live forever if the follow-up
            // subscription webhooks are missed; they overwrite this with the
            // real period end.
            currentPeriodEnd: new Date(Date.now() + 35 * 24 * 60 * 60 * 1000),
          });
          void trackFunnelEvent(db, 'plan_activated', meta.serverId, {
            plan: meta.plan,
            method: 'stripe',
          });
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.created':
      case 'customer.subscription.deleted': {
        const meta = (obj.metadata as Record<string, string>) ?? {};
        const customerId = obj.customer as string;
        const serverId = meta.serverId ?? (customerId ? await serverIdByStripeCustomer(db, customerId) : null);
        if (serverId) {
          const cancelled = event.type === 'customer.subscription.deleted';
          const periodEnd = obj.current_period_end ? new Date((obj.current_period_end as number) * 1000) : null;
          await upsertSubscription(db, {
            serverId,
            plan: cancelled ? 'free' : (meta.plan as Plan) ?? 'community',
            status: cancelled ? 'canceled' : planStatus(obj.status as string),
            stripeCustomerId: customerId ?? null,
            stripeSubscriptionId: (obj.id as string) ?? null,
            currentPeriodEnd: periodEnd,
          });
        }
        break;
      }
      default:
        break;
    }
  } catch (err) {
    captureError(err, { scope: 'stripe-webhook', eventType: event.type });
    return NextResponse.json({ error: 'Handler error' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
