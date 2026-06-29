/**
 * Pricing page (§5.2) — 4 plans with a feature comparison. For signed-in users
 * the CTAs become context-aware (single server → straight to its checkout).
 */

import type { Metadata } from 'next';
import { db, userServersWithPlan } from '@dcrep/db';
import { getSession } from '@/lib/session';
import { PlanCards } from '@/components/PlanCards';
import { planCardData } from '@/lib/plans';
import { waitlistMode } from '@/lib/waitlist';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Simple per-server pricing. Start free, upgrade as your community grows.',
};

export const dynamic = 'force-dynamic';

export default async function PricingPage() {
  const session = await getSession();
  const userServers = session?.user?.id ? await userServersWithPlan(db, session.user.id) : [];
  const single = userServers.length === 1 ? userServers[0] : null;

  return (
    <main className="page">
      <header style={{ textAlign: 'center', marginBottom: 32 }}>
        <div className="eyebrow">Pricing</div>
        <h1 className="display" style={{ fontSize: 36, fontWeight: 700, margin: '8px 0 6px' }}>Simple, per-server pricing</h1>
        <p style={{ color: 'var(--text-2)', maxWidth: 480, margin: '0 auto' }}>
          Start free. Upgrade when your community grows or you want custom scoring and the anti-gaming dashboard.
        </p>
        {single && (
          <p style={{ color: 'var(--text-3)', fontSize: 13, marginTop: 8 }}>
            Showing plans for <b style={{ color: 'var(--text-2)' }}>{single.name}</b> · current plan:{' '}
            <b style={{ color: 'var(--text-2)', textTransform: 'capitalize' }}>{single.plan}</b>
          </p>
        )}
      </header>
      <PlanCards plans={planCardData()} userServers={userServers} currentPlan={single?.plan} waitlistMode={waitlistMode()} />
    </main>
  );
}
