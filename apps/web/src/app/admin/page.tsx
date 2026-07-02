/**
 * Platform-admin control panel (/admin) — restricted to PLATFORM_ADMIN_DISCORD_IDS.
 * Manage every server's plan, block/unblock rule-violating servers, run promo
 * codes, and review crypto payments.
 */

import { redirect } from 'next/navigation';
import { db, funnelCounts, getPlatformStats, listAllServers, listCryptoInvoices, listPromoCodes, listWaitlistEntries } from '@dcrep/db';
import { adminAlertConfigured } from '@dcrep/shared';
import { currentDiscordId, isPlatformAdmin } from '@/lib/platform-admin';
import { AdminDashboard } from '@/components/admin/AdminDashboard';

export const dynamic = 'force-dynamic';

/** Funnel stages in order — installs at the top, money at the bottom. */
const FUNNEL_STAGES: { event: string; label: string }[] = [
  { event: 'server_registered', label: 'Installed' },
  { event: 'server_approved', label: 'Approved' },
  { event: 'setup_completed', label: 'Setup done' },
  { event: 'backfill_completed', label: 'Backfilled' },
  { event: 'checkout_started', label: 'Checkout' },
  { event: 'plan_activated', label: 'Paid' },
];

export default async function AdminPage() {
  const me = await currentDiscordId();
  if (!isPlatformAdmin(me)) redirect('/dashboard');

  const [servers, promos, invoices, waitlist, stats, funnel] = await Promise.all([
    listAllServers(db),
    listPromoCodes(db),
    listCryptoInvoices(db, { limit: 100 }),
    listWaitlistEntries(db),
    getPlatformStats(db),
    funnelCounts(db, 30),
  ]);
  const pendingWaitlist = waitlist.filter((w) => w.status === 'pending').length;
  const funnelByEvent = new Map(funnel.map((f) => [f.event, f]));

  return (
    <main className="page" style={{ maxWidth: 1000 }}>
      <h2 className="display" style={{ fontSize: 24, fontWeight: 700, margin: '0 0 4px' }}>Platform Admin</h2>
      <p style={{ color: 'var(--text-3)', marginTop: 0, marginBottom: 24 }}>
        {servers.length} server{servers.length === 1 ? '' : 's'} · {promos.length} promo code{promos.length === 1 ? '' : 's'} · {invoices.length} payment{invoices.length === 1 ? '' : 's'} · {pendingWaitlist} pending waitlist
      </p>

      <section className="card" style={{ marginBottom: 24 }}>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div className="eyebrow">Activation funnel · last 30 days</div>
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>distinct servers per stage</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${FUNNEL_STAGES.length}, 1fr)`, gap: 8 }}>
          {FUNNEL_STAGES.map((stage, idx) => {
            const row = funnelByEvent.get(stage.event);
            const count = row?.servers ?? 0;
            const prev = idx > 0 ? funnelByEvent.get(FUNNEL_STAGES[idx - 1]!.event)?.servers ?? 0 : null;
            const rate = prev && prev > 0 ? Math.round((count / prev) * 100) : null;
            return (
              <div
                key={stage.event}
                style={{
                  padding: '12px 10px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  textAlign: 'center',
                }}
              >
                <div className="mono" style={{ fontSize: 22, fontWeight: 700 }}>{count}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-2)', marginTop: 2 }}>{stage.label}</div>
                <div style={{ fontSize: 10.5, color: 'var(--text-3)', marginTop: 4, minHeight: 13 }}>
                  {rate !== null ? `${rate}% of prev` : ' '}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AdminDashboard
        servers={servers.map((s) => ({
          id: s.id,
          name: s.name,
          plan: s.plan,
          status: s.status,
          currentPeriodEnd: s.currentPeriodEnd ? s.currentPeriodEnd.toISOString() : null,
          blockedAt: s.blockedAt ? s.blockedAt.toISOString() : null,
          blockReason: s.blockReason,
          waitlistApproved: s.waitlistApproved,
        }))}
        promos={promos.map((p) => ({
          id: p.id,
          code: p.code,
          kind: p.kind,
          value: p.value,
          planRestriction: p.planRestriction,
          boundDiscordId: p.boundDiscordId,
          maxRedemptions: p.maxRedemptions,
          redemptionCount: p.redemptionCount,
          perUserLimit: p.perUserLimit,
          active: p.active,
          startsAt: p.startsAt ? p.startsAt.toISOString() : null,
          expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
        }))}
        invoices={invoices.map((i) => ({
          id: i.id,
          serverId: i.serverId,
          plan: i.plan,
          token: i.token,
          chain: i.chain,
          amountUsd: (i.amountUsdCents / 100).toFixed(2),
          status: i.status,
          txHash: i.txHash,
          payerAddress: i.payerAddress,
          createdAt: i.createdAt.toISOString(),
        }))}
        waitlist={waitlist.map((w) => ({
          id: w.id,
          discordHandle: w.discordHandle,
          email: w.email,
          serverName: w.serverName,
          note: w.note,
          status: w.status,
          createdAt: w.createdAt.toISOString(),
        }))}
        stats={stats}
        alertConfigured={adminAlertConfigured()}
      />
    </main>
  );
}
