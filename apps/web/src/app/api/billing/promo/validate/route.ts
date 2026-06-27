import { NextResponse } from 'next/server';
import type { Plan } from '@dcrep/shared';
import { getSession } from '@/lib/session';
import { isSameOrigin } from '@/lib/security';
import { rateLimit, sweep } from '@/lib/rate-limit';
import { evaluatePromo } from '@/lib/promo';
import { priceCents, type BillingPeriod, type PaidPlan } from '@/lib/crypto';

export const runtime = 'nodejs';

const PAID_PLANS: Plan[] = ['community', 'pro'];

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  sweep();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!rateLimit(`promo:${session.user.id}`, 30, 60_000).ok)
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });

  const body = (await req.json()) as { plan?: Plan; period?: BillingPeriod; code?: string };
  const plan = body.plan;
  const period: BillingPeriod = body.period === 'annual' ? 'annual' : 'monthly';
  const code = body.code?.trim();
  if (!plan || !PAID_PLANS.includes(plan) || !code)
    return NextResponse.json({ error: 'Missing plan or code.' }, { status: 400 });

  const base = priceCents(plan as PaidPlan, period);
  const effect = await evaluatePromo(code, plan, session.user.id, base);
  if (!effect.ok) return NextResponse.json({ valid: false, error: effect.error });

  const finalCents = base - effect.discountCents;
  return NextResponse.json({
    valid: true,
    baseUsd: (base / 100).toFixed(2),
    discountUsd: (effect.discountCents / 100).toFixed(2),
    finalUsd: (finalCents / 100).toFixed(2),
    bonusDays: effect.bonusDays,
    kind: effect.promo?.kind,
  });
}
