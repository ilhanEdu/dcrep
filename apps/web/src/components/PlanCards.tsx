'use client';

/**
 * Plan comparison cards (presentational). Plan data is computed server-side and
 * passed in as props so this client component never imports workspace packages.
 *
 * On the public pricing page, `userServers` makes the CTAs context-aware:
 *  - 1 server  → jump straight to that server's Billing checkout (current plan shown)
 *  - multiple  → route to the dashboard to pick a server
 *  - signed out → route to sign-in
 */

import { useState } from 'react';

export interface PlanCard {
  plan: string;
  priceMonthlyUsd: number;
  features: string[];
  highlight?: boolean;
}

interface UserServer {
  id: string;
  name: string;
  plan: string;
}

const RANK: Record<string, number> = { free: 0, community: 1, pro: 2, enterprise: 3 };
const X_DM = 'https://x.com/ilhanEdu';

export function PlanCards({
  plans,
  serverId,
  currentPlan,
  userServers,
  waitlistMode = false,
}: {
  plans: PlanCard[];
  serverId?: string;
  currentPlan?: string;
  userServers?: UserServer[];
  waitlistMode?: boolean;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const single = userServers && userServers.length === 1 ? userServers[0] : null;
  const signedIn = Boolean(userServers && userServers.length > 0);
  // During the waitlist, anyone without an already-tracked (i.e. approved) server
  // is funnelled to the signup page instead of into checkout/onboarding.
  const gated = waitlistMode && !serverId && (!userServers || userServers.length === 0);

  async function choose(plan: string) {
    if (plan === 'enterprise') {
      window.open(X_DM, '_blank');
      return;
    }
    if (gated) {
      window.location.href = '/waitlist';
      return;
    }
    // In-dashboard usage (legacy Stripe path) — only when a serverId is provided.
    if (serverId) {
      if (plan === 'free') return;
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
      return;
    }
    // Public pricing page.
    if (plan === 'free') {
      window.location.href = signedIn ? '/dashboard' : '/login?callbackUrl=/dashboard';
      return;
    }
    if (single) {
      window.location.href = `/dashboard/${single.id}/admin/billing`;
      return;
    }
    window.location.href = signedIn ? '/dashboard' : '/login?callbackUrl=/dashboard';
  }

  function label(p: PlanCard, current: boolean): string {
    if (loading === p.plan) return 'Starting…';
    if (current) return 'Current plan';
    if (p.plan === 'enterprise') return 'Contact sales';
    if (gated) return 'Join the waitlist →';
    if (p.plan === 'free') return 'Get started';
    if (serverId) return 'Upgrade';
    if (single && currentPlan) {
      if (RANK[p.plan]! > RANK[currentPlan]!) return 'Upgrade →';
      if (RANK[p.plan]! < RANK[currentPlan]!) return 'Included';
      return 'Renew →';
    }
    return 'Choose a server →';
  }

  return (
    <>
      {error && <div className="card" style={{ borderColor: 'var(--bad)', color: 'var(--bad)', marginBottom: 16, fontSize: 13 }}>{error}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        {plans.map((p) => {
          const current = currentPlan === p.plan;
          const lower = Boolean(single && currentPlan && p.plan !== 'enterprise' && RANK[p.plan]! < RANK[currentPlan]!);
          return (
            <div
              key={p.plan}
              className="card"
              style={{ borderColor: p.highlight ? 'var(--accent)' : 'var(--border)', display: 'flex', flexDirection: 'column', gap: 14, opacity: lower ? 0.6 : 1 }}
            >
              <div>
                <div className="display" style={{ fontSize: 18, fontWeight: 700, textTransform: 'capitalize' }}>
                  {p.plan}
                  {current && <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--good)', marginLeft: 8 }}>● current</span>}
                </div>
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
                disabled={current || lower || loading === p.plan}
                onClick={() => choose(p.plan)}
              >
                {label(p, current)}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
