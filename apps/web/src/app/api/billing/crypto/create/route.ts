import { NextResponse } from 'next/server';
import type { Plan } from '@dcrep/shared';
import {
  db,
  createCryptoInvoice,
  getSubscription,
  pendingInvoiceAmounts,
  recordPromoRedemption,
  trackFunnelEvent,
  upsertSubscription,
} from '@dcrep/db';
import { getServerAccess, getSession } from '@/lib/session';
import { isSameOrigin } from '@/lib/security';
import { rateLimit } from '@/lib/rate-limit';
import { evaluatePromo } from '@/lib/promo';
import {
  CHAINS,
  PAYOUT_WALLET,
  PERIOD_DAYS,
  VERIFY_GRACE_MS,
  formatTokenAmount,
  priceCents,
  randomTag,
  toTokenBaseUnits,
  uniqueTagBaseUnits,
  type BillingPeriod,
  type ChainKey,
  type PaidPlan,
} from '@/lib/crypto';

export const runtime = 'nodejs';

const PAID_PLANS: Plan[] = ['community', 'pro'];
const INVOICE_TTL_MS = 60 * 60 * 1000; // 1 hour
const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!(await rateLimit(`crypto-create:${session.user.id}`, 15, 60_000)).ok)
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });

  const body = (await req.json()) as {
    serverId?: string;
    plan?: Plan;
    period?: BillingPeriod;
    chain?: ChainKey;
    promoCode?: string;
  };
  const { serverId } = body;
  const plan = body.plan;
  const period: BillingPeriod = body.period === 'annual' ? 'annual' : 'monthly';
  const chainKey = body.chain;

  if (!serverId || !plan || !PAID_PLANS.includes(plan))
    return NextResponse.json({ error: 'Choose a valid plan.' }, { status: 400 });
  if (!chainKey || !CHAINS[chainKey])
    return NextResponse.json({ error: 'Choose a payment network.' }, { status: 400 });

  const access = await getServerAccess(serverId);
  if (!access || !access.isAdmin)
    return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });

  const chain = CHAINS[chainKey];
  const base = priceCents(plan as PaidPlan, period);
  let amountCents = base;
  let discountCents = 0;
  let periodDays = PERIOD_DAYS[period];
  let promoCodeId: string | null = null;

  const codeRaw = body.promoCode?.trim();
  if (codeRaw) {
    const effect = await evaluatePromo(codeRaw, plan, session.user.id, base);
    if (!effect.ok) return NextResponse.json({ error: effect.error }, { status: 400 });
    discountCents = effect.discountCents;
    amountCents = base - discountCents;
    periodDays += effect.bonusDays;
    promoCodeId = effect.promo?.id ?? null;
  }

  // Fully discounted (100%-off promo) → activate for free, no on-chain payment.
  if (amountCents <= 0) {
    if (!promoCodeId)
      return NextResponse.json({ error: 'Nothing to pay.' }, { status: 400 });
    const sub = await getSubscription(db, access.server.id);
    const now = Date.now();
    const start = sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > now ? sub.currentPeriodEnd.getTime() : now;
    const currentPeriodEnd = new Date(start + periodDays * DAY_MS);
    await upsertSubscription(db, { serverId: access.server.id, plan, status: 'active', currentPeriodEnd });
    await recordPromoRedemption(db, {
      promoId: promoCodeId,
      serverId: access.server.id,
      discordUserId: session.user.id,
      invoiceId: null,
    });
    void trackFunnelEvent(db, 'plan_activated', access.server.id, { plan, method: 'promo' });
    return NextResponse.json({
      freeActivated: true,
      plan,
      currentPeriodEnd: currentPeriodEnd.toISOString(),
    });
  }

  // Give the invoice a unique exact amount (base price + tiny tag) that no other
  // still-payable invoice on this chain+token shares. Exact-amount verification
  // then binds a transfer to exactly one invoice — uncheatable with a borrowed tx.
  const baseUnits = BigInt(toTokenBaseUnits(amountCents, chain.decimals));
  const taken = new Set(await pendingInvoiceAmounts(db, chainKey, chain.token, VERIFY_GRACE_MS));
  let expectedTokenAmount = (baseUnits + uniqueTagBaseUnits(chain.decimals, randomTag())).toString();
  for (let i = 0; i < 40 && taken.has(expectedTokenAmount); i++) {
    expectedTokenAmount = (baseUnits + uniqueTagBaseUnits(chain.decimals, randomTag())).toString();
  }
  const expiresAt = new Date(Date.now() + INVOICE_TTL_MS);

  const invoice = await createCryptoInvoice(db, {
    serverId: access.server.id,
    plan,
    period,
    periodDays,
    chain: chainKey,
    token: chain.token,
    toAddress: PAYOUT_WALLET,
    amountUsdCents: amountCents,
    discountUsdCents: discountCents,
    expectedTokenAmount,
    promoCodeId,
    expiresAt,
    createdByDiscordId: session.user.id,
  });

  void trackFunnelEvent(db, 'checkout_started', access.server.id, {
    plan,
    method: 'crypto',
    chain: chainKey,
  });

  return NextResponse.json({
    invoiceId: invoice.id,
    chain: chain.key,
    chainLabel: chain.label,
    token: chain.token,
    toAddress: PAYOUT_WALLET,
    amountUsd: (amountCents / 100).toFixed(2),
    amountToken: formatTokenAmount(expectedTokenAmount, chain.decimals),
    discountUsd: (discountCents / 100).toFixed(2),
    periodDays,
    expiresAt: expiresAt.toISOString(),
  });
}
