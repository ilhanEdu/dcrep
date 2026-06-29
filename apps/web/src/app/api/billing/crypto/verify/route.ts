import { NextResponse } from 'next/server';
import {
  db,
  getCryptoInvoice,
  getSubscription,
  markInvoicePaid,
  recordPromoRedemption,
  txHashUsed,
  upsertSubscription,
} from '@dcrep/db';
import { getServerAccess, getSession } from '@/lib/session';
import { isSameOrigin } from '@/lib/security';
import { rateLimit, sweep } from '@/lib/rate-limit';
import { CHAINS, verifyTransfer, type ChainKey } from '@/lib/crypto';
import { alertPayment } from '@/lib/admin-alert';

export const runtime = 'nodejs';

const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  sweep();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // Verification hits a public RPC — keep it modestly rate-limited.
  if (!rateLimit(`crypto-verify:${session.user.id}`, 20, 60_000).ok)
    return NextResponse.json({ error: 'Too many requests. Wait a moment.' }, { status: 429 });

  const { invoiceId, txHash } = (await req.json()) as { invoiceId?: string; txHash?: string };
  if (!invoiceId || !txHash)
    return NextResponse.json({ error: 'Missing invoice or transaction hash.' }, { status: 400 });

  const invoice = await getCryptoInvoice(db, invoiceId);
  if (!invoice) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 });

  const access = await getServerAccess(invoice.serverId);
  if (!access || !access.isAdmin)
    return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });

  if (invoice.status === 'paid')
    return NextResponse.json({ ok: true, alreadyPaid: true });

  const hash = txHash.trim();
  if (await txHashUsed(db, hash))
    return NextResponse.json({ error: 'This transaction has already been used.' }, { status: 400 });

  const chain = CHAINS[invoice.chain as ChainKey];
  if (!chain) return NextResponse.json({ error: 'Unknown payment network.' }, { status: 400 });

  const result = await verifyTransfer(chain, hash, invoice.toAddress, invoice.expectedTokenAmount);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  // Reject historical transactions (a borrowed/forwarded hash). A legitimate
  // payment for this invoice is mined at/after the invoice was created; allow a
  // grace window so "pay first, generate invoice shortly after" still works.
  const GRACE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
  if (result.blockTimestamp) {
    const minTs = (invoice.createdAt.getTime() - GRACE_MS) / 1000;
    if (result.blockTimestamp < minTs) {
      return NextResponse.json(
        { error: 'This transaction predates the invoice. Please pay with a new transaction for this invoice.' },
        { status: 400 },
      );
    }
  }

  // Payment verified — grant access. Stack time onto any existing future period.
  const sub = await getSubscription(db, invoice.serverId);
  const now = Date.now();
  const base = sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > now
    ? sub.currentPeriodEnd.getTime()
    : now;
  const currentPeriodEnd = new Date(base + invoice.periodDays * DAY_MS);

  await markInvoicePaid(db, invoice.id, hash, result.from ?? null);
  await upsertSubscription(db, {
    serverId: invoice.serverId,
    plan: invoice.plan,
    status: 'active',
    currentPeriodEnd,
  });
  if (invoice.promoCodeId) {
    await recordPromoRedemption(db, {
      promoId: invoice.promoCodeId,
      serverId: invoice.serverId,
      discordUserId: session.user.id,
      invoiceId: invoice.id,
    });
  }

  await alertPayment({
    serverName: access.server.name,
    plan: invoice.plan,
    amountUsd: invoice.amountUsdCents / 100,
    chain: invoice.chain,
    token: invoice.token,
  });

  return NextResponse.json({
    ok: true,
    plan: invoice.plan,
    currentPeriodEnd: currentPeriodEnd.toISOString(),
    confirmations: result.confirmations,
  });
}
