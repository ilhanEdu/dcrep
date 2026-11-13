/**
 * Platform-admin control panel (/admin) — restricted to PLATFORM_ADMIN_DISCORD_IDS.
 * Manage every server's plan, block/unblock rule-violating servers, run promo
 * codes, review crypto payments, and read the traffic + activation funnels.
 */

import { redirect } from 'next/navigation';
import {
  cohortFunnel,
  conversionCounts,
  db,
  deviceBreakdown,
  getPlatformStats,
  listAllServers,
  listCryptoInvoices,
  listPromoCodes,
  listWaitlistEntries,
  topCountries,
  topPages,
  topReferrers,
  topSources,
  retentionCohorts,
  serverHealth,
  trafficSummary,
  trafficTimeseries,
} from '@dcrep/db';
import { adminAlertConfigured } from '@dcrep/shared';
import { currentDiscordId, isPlatformAdmin } from '@/lib/platform-admin';
import { AdminDashboard } from '@/components/admin/AdminDashboard';

export const dynamic = 'force-dynamic';

const WINDOW_DAYS = 30;
const RETENTION_WEEKS = 8;

export default async function AdminPage() {
  const me = await currentDiscordId();
  if (!isPlatformAdmin(me)) redirect('/dashboard');

  /**
   * Analytics and retention are supplementary. Server management, payments and
   * the waitlist queue are the operational core of this page, and a reporting
   * query must never be the reason you can't reach them — an unapplied
   * migration or a slow aggregate would otherwise 500 the whole panel.
   *
   * Each falls back to an empty result and raises a banner instead.
   */
  let degraded = false;
  async function optional<T>(work: Promise<T>, fallback: T): Promise<T> {
    try {
      return await work;
    } catch (err) {
      degraded = true;
      console.error('[admin] supplementary query failed:', err);
      return fallback;
    }
  }

  const emptySummary = {
    visitors: 0,
    sessions: 0,
    pageviews: 0,
    bounceRate: 0,
    previous: { visitors: 0, sessions: 0, pageviews: 0, bounceRate: 0 },
  };

  const [
    servers,
    promos,
    invoices,
    waitlist,
    stats,
    funnel,
    summary,
    series,
    pages,
    referrers,
    sources,
    countries,
    devices,
    conversion,
    cohorts,
    health,
  ] = await Promise.all([
    listAllServers(db),
    listPromoCodes(db),
    listCryptoInvoices(db, { limit: 100 }),
    listWaitlistEntries(db),
    getPlatformStats(db),
    optional(cohortFunnel(db, WINDOW_DAYS), {
      cohortSize: 0,
      windowDays: WINDOW_DAYS,
      stages: [],
    }),
    optional(trafficSummary(db, WINDOW_DAYS), emptySummary),
    optional(trafficTimeseries(db, WINDOW_DAYS), []),
    optional(topPages(db, WINDOW_DAYS), []),
    optional(topReferrers(db, WINDOW_DAYS), []),
    optional(topSources(db, WINDOW_DAYS), []),
    optional(topCountries(db, WINDOW_DAYS), []),
    optional(deviceBreakdown(db, WINDOW_DAYS), []),
    optional(conversionCounts(db, WINDOW_DAYS), {
      visitors: 0,
      inviteClicks: 0,
      ctaClicks: 0,
      inviteRate: 0,
    }),
    optional(retentionCohorts(db, RETENTION_WEEKS), []),
    optional(serverHealth(db), []),
  ]);
  const pendingWaitlist = waitlist.filter((w) => w.status === 'pending').length;

  return (
    <main className="page page-wide">
      <h2 className="display" style={{ fontSize: 24, fontWeight: 700, margin: '0 0 4px' }}>Platform Admin</h2>
      <p style={{ color: 'var(--text-3)', marginTop: 0, marginBottom: 24 }}>
        {servers.length} server{servers.length === 1 ? '' : 's'} · {promos.length} promo code{promos.length === 1 ? '' : 's'} · {invoices.length} payment{invoices.length === 1 ? '' : 's'} · {pendingWaitlist} pending waitlist
      </p>

      {degraded && (
        <div
          className="card"
          style={{ borderColor: 'var(--warn)', color: 'var(--warn)', fontSize: 13, marginBottom: 20 }}
        >
          Reporting data is unavailable — the rest of this panel still works. The usual cause is an
          unapplied migration: run <b className="mono">npm run db:migrate</b>. Check the server log
          for the underlying error.
        </div>
      )}

      <AdminDashboard
        funnel={funnel}
        traffic={{
          summary,
          series,
          pages,
          referrers,
          sources,
          countries,
          devices,
          conversion,
          windowDays: WINDOW_DAYS,
        }}
        health={{ cohorts, servers: health, retentionWeeks: RETENTION_WEEKS }}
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
