/**
 * Server dashboard (§5.6) — the logged-in member's standing in one server:
 * score breakdown, 30-day chart, contribution feed, and endorsements given /
 * received.
 */

import { notFound } from 'next/navigation';
import { getServerAccess } from '@/lib/session';
import { isServerApproved } from '@/lib/waitlist';
import { isPlatformAdmin } from '@/lib/platform-admin';
import { WaitlistedNotice } from '@/components/WaitlistedNotice';
import { loadServerDashboard } from '@/lib/data/dashboard';
import { memberCapStatus } from '@/lib/plan';
import { ServerNav } from '@/components/ServerNav';
import { SetupBanner } from '@/components/SetupBanner';
import { MemberCapBanner } from '@/components/MemberCapBanner';
import { ScoreBreakdown } from '@/components/ui/ScoreBreakdown';
import { Sparkline } from '@/components/ui/Sparkline';
import { TierChip } from '@/components/ui/TierChip';
import { contributionTypeColor, contributionTypeLabel, relativeTime, tierColorVar } from '@/lib/display';

export const dynamic = 'force-dynamic';

export default async function ServerDashboard({ params }: { params: { serverId: string } }) {
  const access = await getServerAccess(params.serverId);
  if (!access) notFound();

  if (!isServerApproved(access.server) && !isPlatformAdmin(access.discordUserId)) {
    return <WaitlistedNotice serverName={access.server.name} />;
  }

  const data = await loadServerDashboard(params.serverId, access.discordUserId);
  if (!data) {
    return (
      <main className="page">
        <ServerNav serverId={params.serverId} serverName={access.server.name} active="dashboard" isMod={access.isMod} isAdmin={access.isAdmin} />
        <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--text-2)' }}>
          You don&apos;t have any tracked activity in <b>{access.server.name}</b> yet. Start contributing and your
          reputation will appear here.
        </div>
      </main>
    );
  }

  const { profile, rank, feed, received, given } = data;
  const latest = profile.history[profile.history.length - 1];
  const scores = {
    Q: Math.round(latest?.q ?? 0),
    V: Math.round(latest?.v ?? 0),
    I: Math.round(latest?.i ?? 0),
    C: Math.round(latest?.c ?? 0),
  };
  const series = profile.history.map((h) => h.total);
  const cap = access.isAdmin ? await memberCapStatus(params.serverId) : null;

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="dashboard" isMod={access.isMod} isAdmin={access.isAdmin} />
      {!access.server.setupComplete && <SetupBanner serverId={params.serverId} isAdmin={access.isAdmin} />}
      {cap?.over && cap.cap != null && (
        <MemberCapBanner serverId={params.serverId} count={cap.count} cap={cap.cap} plan={cap.plan} />
      )}

      <section className="card row-between" style={{ marginBottom: 20, flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <TierChip tier={profile.tier} />
          {rank && <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Rank <b className="mono">#{rank.rank}</b> of {rank.of}</span>}
          {profile.vacationMode && <span className="chip chip-muted">On vacation</span>}
          {profile.optedOut && <span className="chip chip-muted" style={{ color: 'var(--warn)' }}>Opted out</span>}
        </div>
        <div className="mono" style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ fontSize: 44, fontWeight: 600, lineHeight: 1, color: tierColorVar(profile.tier) }}>{profile.score}</span>
          <span style={{ fontSize: 15, color: 'var(--text-3)' }}>/1000</span>
        </div>
      </section>

      <ScoreBreakdown scores={scores} score={profile.score} />
      <div style={{ height: 20 }} />

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="eyebrow" style={{ marginBottom: 6 }}>Score · last 30 days</div>
        <div style={{ margin: '6px -4px 0' }}>
          <Sparkline values={series} color={tierColorVar(profile.tier)} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <div className="card">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Contribution feed · 30 days</div>
          {feed.length === 0 ? (
            <div style={{ color: 'var(--text-3)', fontSize: 13 }}>No contributions in the last 30 days.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {feed.map((c) => (
                <div key={c.messageDiscordId} style={{ display: 'flex', gap: 12, padding: 12, borderRadius: 'var(--radius-md)', background: 'var(--surface-2)', border: '1px solid var(--border)', opacity: c.voided ? 0.5 : 1 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em', padding: '2px 7px', borderRadius: 5, background: `color-mix(in oklab, ${contributionTypeColor(c.type)} 16%, transparent)`, color: contributionTypeColor(c.type) }}>
                        {contributionTypeLabel(c.type)}
                      </span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>#{c.channelType} · {relativeTime(c.scoredAt)}</span>
                      {c.voided && <span style={{ fontSize: 10.5, color: 'var(--bad)', fontWeight: 700 }}>VOIDED</span>}
                    </div>
                    <div style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.snippet || '—'}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flex: 'none' }}>
                    <span className="mono" style={{ fontSize: 15, fontWeight: 600, color: 'var(--good)' }}>{c.qualityScore}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-3)' }}>♥ {c.reactionCount}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Endorsements received</div>
            {received.length === 0 ? (
              <div style={{ color: 'var(--text-3)', fontSize: 13 }}>None yet.</div>
            ) : (
              received.map((e, i) => (
                <div key={i} style={{ padding: '8px 0', borderBottom: i < received.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{e.from} {e.type === 'mod_high_value' && <span style={{ color: 'var(--accent-2)', fontSize: 11 }}>· High Value</span>}</div>
                  {e.reason && <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{e.reason}</div>}
                </div>
              ))
            )}
          </div>
          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 14 }}>Endorsements given</div>
            {given.length === 0 ? (
              <div style={{ color: 'var(--text-3)', fontSize: 13 }}>None yet.</div>
            ) : (
              given.map((e, i) => (
                <div key={i} style={{ padding: '8px 0', borderBottom: i < given.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{e.to}</div>
                  {e.reason && <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{e.reason}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
