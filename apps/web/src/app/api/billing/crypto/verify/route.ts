import { NextResponse } from 'next/server';
import {
  db,
  extendSubscription,
  getCryptoInvoice,
  markInvoicePaid,
  recordPromoRedemption,
  trackFunnelEvent,
  txHashUsed,
} from '@dcrep/db';
import { getServerAccess, getSession } from '@/lib/session';
import { isSameOrigin } from '@/lib/security';
import { rateLimit } from '@/lib/rate-limit';
import { CHAINS, VERIFY_GRACE_MS, verifyTransfer, type ChainKey } from '@/lib/crypto';
import { alertPayment } from '@/lib/admin-alert';
import { captureError } from '@/lib/observability';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // Verification hits a public RPC — keep it modestly rate-limited.
  if (!(await rateLimit(`crypto-verify:${session.user.id}`, 20, 60_000)).ok)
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

  // An invoice stays verifiable until expiry + a grace window (someone who
  // sent funds near the end of the TTL must still be able to submit the hash).
  // Past that, its unique amount may have been re-issued to another invoice.
  if (invoice.expiresAt.getTime() + VERIFY_GRACE_MS < Date.now()) {
    return NextResponse.json(
      { error: 'This invoice has expired. Create a new one — if you already paid this invoice, contact support.' },
      { status: 400 },
    );
  }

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

  // Settle the invoice first — the conditional update + tx_hash UNIQUE
  // constraint make this the serialization point, so concurrent verifies of
  // the same invoice (or the same hash on another invoice) can't double-grant.
  let settled: boolean;
  try {
    settled = await markInvoicePaid(db, invoice.id, hash, result.from ?? null);
  } catch (err) {
    // tx_hash unique violation — the hash settled another invoice concurrently.
    captureError(err, { scope: 'crypto-verify', invoiceId: invoice.id });
    return NextResponse.json({ error: 'This transaction has already been used.' }, { status: 400 });
  }
  if (!settled) return NextResponse.json({ ok: true, alreadyPaid: true });

  // Grant access — atomically stacks time onto any remaining paid period.
  const currentPeriodEnd = await extendSubscription(
    db,
    invoice.serverId,
    invoice.plan,
    invoice.periodDays,
  );
  if (invoice.promoCodeId) {
    await recordPromoRedemption(db, {
      promoId: invoice.promoCodeId,
      serverId: invoice.serverId,
      discordUserId: session.user.id,
      invoiceId: invoice.id,
    });
  }

  void trackFunnelEvent(db, 'plan_activated', invoice.serverId, {
    plan: invoice.plan,
    method: 'crypto',
    amountUsdCents: invoice.amountUsdCents,
  });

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
