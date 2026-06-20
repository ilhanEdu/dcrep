/**
 * Billing (§5.14) — current plan + upgrade/downgrade via Stripe Checkout.
 */

import { db, getSubscription } from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { PlanCards } from '@/components/PlanCards';
import { planCardData } from '@/lib/plans';
import { stripeConfigured } from '@/lib/stripe';

export const dynamic = 'force-dynamic';

export default async function BillingPage({
  params,
  searchParams,
}: {
  params: { serverId: string };
  searchParams: { status?: string };
}) {
  const access = await requireAdmin(params.serverId);
  const sub = await getSubscription(db, access.server.id);

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="admin" isMod={access.isMod} isAdmin={access.isAdmin} />
      <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px' }}>Billing</h2>
      <p style={{ color: 'var(--text-3)', marginTop: 0, marginBottom: 20 }}>
        Current plan: <b style={{ color: 'var(--text)', textTransform: 'capitalize' }}>{sub.plan}</b>
        {sub.currentPeriodEnd && ` · renews ${sub.currentPeriodEnd.toLocaleDateString()}`}
      </p>

      {searchParams.status === 'success' && (
        <div className="card" style={{ borderColor: 'var(--good)', color: 'var(--good)', marginBottom: 16, fontSize: 14 }}>
          Payment received — your plan will update once Stripe confirms the subscription.
        </div>
      )}
      {searchParams.status === 'cancelled' && (
        <div className="card" style={{ marginBottom: 16, fontSize: 14, color: 'var(--text-2)' }}>Checkout cancelled.</div>
      )}
      {!stripeConfigured() && (
        <div className="card" style={{ marginBottom: 16, fontSize: 13, color: 'var(--warn)' }}>
          Stripe isn&apos;t configured on this deployment — upgrades are disabled until <code>STRIPE_SECRET_KEY</code> is set.
        </div>
      )}

      <PlanCards plans={planCardData()} serverId={params.serverId} currentPlan={sub.plan} />
    </main>
  );
}
