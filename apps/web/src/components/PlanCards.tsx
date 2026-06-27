'use client';

/**
 * Plan comparison cards (presentational). Plan data is computed server-side and
 * passed in as props so this client component never imports workspace packages
 * (which would pull Node built-ins into the browser bundle).
 *
 * With `serverId`, the buttons start Stripe Checkout; without it (public
 * pricing) they route to sign-in.
 */

import { useState } from 'react';

export interface PlanCard {
  plan: string;
  priceMonthlyUsd: number;
  features: string[];
  highlight?: boolean;
}

export function PlanCards({
  plans,
  serverId,
  currentPlan,
}: {
  plans: PlanCard[];
  serverId?: string;
  currentPlan?: string;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: string) {
    if (plan === 'enterprise' && !serverId) {
      window.location.href = 'mailto:sales@dcrep.xyz?subject=dcRep Enterprise';
      return;
    }
    if (!serverId) {
      // Public pricing page: send to the dashboard to pick a server, then its
      // Billing page has the crypto checkout. (Dashboard redirects to login if
      // not signed in.)
      window.location.href = '/dashboard';
      return;
    }
    if (plan === 'free') return;
    if (plan === 'enterprise') {
      window.location.href = 'mailto:sales@dcrep.xyz?subject=dcRep Enterprise';
      return;
    }
    setLoading(plan);
    setError(null);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, plan }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setError(data.error ?? 'Could not start checkout.');
    } catch {
      setError('Could not start checkout.');
    } finally {
      setLoading(null);
    }
  }

  return (
    <>
      {error && <div className="card" style={{ borderColor: 'var(--bad)', color: 'var(--bad)', marginBottom: 16, fontSize: 13 }}>{error}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        {plans.map((p) => {
          const current = currentPlan === p.plan;
          return (
            <div
              key={p.plan}
              className="card"
              style={{ borderColor: p.highlight ? 'var(--accent)' : 'var(--border)', display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div>
                <div className="display" style={{ fontSize: 18, fontWeight: 700, textTransform: 'capitalize' }}>{p.plan}</div>
                <div className="mono" style={{ fontSize: 30, fontWeight: 600, marginTop: 6 }}>
                  ${p.priceMonthlyUsd}
                  <span style={{ fontSize: 13, color: 'var(--text-3)' }}>/mo</span>
                </div>
              </div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                {p.features.map((f) => (
                  <li key={f} style={{ fontSize: 13, color: 'var(--text-2)', display: 'flex', gap: 8 }}>
                    <span style={{ color: 'var(--good)' }}>✓</span> {f}
                  </li>
                ))}
              </ul>
              <button
                className={`btn ${p.highlight ? 'btn-primary' : 'btn-ghost'}`}
                disabled={current || loading === p.plan}
                onClick={() => choose(p.plan)}
              >
                {current ? 'Current plan' : loading === p.plan ? 'Starting…' : p.plan === 'free' ? 'Get started' : p.plan === 'enterprise' ? 'Contact sales' : !serverId ? 'Choose a server →' : 'Upgrade'}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
