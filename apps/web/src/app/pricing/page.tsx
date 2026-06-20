/**
 * Pricing page (§5.2) — 4 plans with a feature comparison. The cards link to
 * sign-in (checkout happens from a server's admin → billing page).
 */

import type { Metadata } from 'next';
import { PlanCards } from '@/components/PlanCards';
import { planCardData } from '@/lib/plans';

export const metadata: Metadata = {
  title: 'Pricing — dcRep',
  description: 'Simple per-server pricing. Start free, upgrade as your community grows.',
};

export default function PricingPage() {
  return (
    <main className="page">
      <header style={{ textAlign: 'center', marginBottom: 32 }}>
        <div className="eyebrow">Pricing</div>
        <h1 className="display" style={{ fontSize: 36, fontWeight: 700, margin: '8px 0 6px' }}>Simple, per-server pricing</h1>
        <p style={{ color: 'var(--text-2)', maxWidth: 480, margin: '0 auto' }}>
          Start free. Upgrade when your community grows or you want custom scoring and the anti-gaming dashboard.
        </p>
      </header>
      <PlanCards plans={planCardData()} />
    </main>
  );
}
