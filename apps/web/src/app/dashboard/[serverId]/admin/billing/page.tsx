/**
 * Billing — current plan + crypto checkout (USDC/Ethereum, USDT/BSC). Payments
 * settle directly to the project wallet; access is granted after the on-chain
 * transfer is verified. (Stripe remains wired but crypto is the primary path.)
 */

import { db, getSubscription } from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { CryptoCheckout } from '@/components/CryptoCheckout';

export const dynamic = 'force-dynamic';

export default async function BillingPage({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);
  const sub = await getSubscription(db, access.server.id);
  const active = sub.plan !== 'free' && (!sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() > Date.now());

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="admin" isMod={access.isMod} isAdmin={access.isAdmin} />
      <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px' }}>Billing</h2>
      <p style={{ color: 'var(--text-3)', marginTop: 0, marginBottom: 20 }}>
        Current plan: <b style={{ color: active ? 'var(--good)' : 'var(--text)', textTransform: 'capitalize' }}>{sub.plan}</b>
        {sub.currentPeriodEnd && sub.plan !== 'free' && ` · ${active ? 'active until' : 'expired'} ${sub.currentPeriodEnd.toLocaleDateString()}`}
      </p>

      <div style={{ display: 'grid', gap: 16, maxWidth: 560 }}>
        <CryptoCheckout serverId={params.serverId} currentPlan={sub.plan} />
        <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>
          Plans are USD-priced and paid in stablecoins (1 USDC/USDT ≈ $1). Crypto subscriptions don&apos;t auto-renew —
          pay again before expiry to extend; paying early stacks onto your remaining time. Compare features on the{' '}
          <a href="/pricing" style={{ color: 'var(--accent)' }}>pricing page</a>.
        </p>
      </div>
    </main>
  );
}
