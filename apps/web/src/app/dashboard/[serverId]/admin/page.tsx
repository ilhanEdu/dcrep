/**
 * Admin home (§5.12) — server health metrics, top contributors, recent score
 * events, and links to config / billing / audit / danger.
 */

import { db, getLeaderboard, getRecentScoreEvents, getServerBrain, getServerStats } from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { SetupBanner } from '@/components/SetupBanner';
import { relativeTime } from '@/lib/display';

export const dynamic = 'force-dynamic';

export default async function AdminHome({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);
  const [stats, top, events, { brain, examples }] = await Promise.all([
    getServerStats(db, access.server.id),
    getLeaderboard(db, access.server.id, 'top', 5),
    getRecentScoreEvents(db, access.server.id, 20),
    getServerBrain(db, access.server.id, 1),
  ]);
  const brainUntrained = !brain.about.trim() && examples.length === 0;

  const links = [
    { href: 'config', label: 'Server config', desc: 'Channels, weights, tiers, roles' },
    { href: 'billing', label: 'Billing', desc: 'Plan & subscription' },
    { href: 'brain', label: 'AI Brain', desc: 'Teach the AI judge your quality bar' },
    { href: 'audit', label: 'Audit log', desc: 'Every admin/mod action' },
    { href: 'danger', label: 'Danger zone', desc: 'Reset or remove dcRep' },
  ];

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="admin" isMod={access.isMod} isAdmin={access.isAdmin} />
      {!access.server.setupComplete && <SetupBanner serverId={params.serverId} isAdmin={access.isAdmin} />}

      {access.server.setupComplete && brainUntrained && (
        <a href={`/dashboard/${params.serverId}/admin/brain`} className="card"
          style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, marginBottom: 20, border: '1px solid color-mix(in oklab, var(--accent-2) 40%, var(--border))' }}>
          <span style={{ fontSize: 22 }}>🧠</span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700 }}>Teach your AI brain</span>
            <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-3)', marginTop: 2 }}>
              2 minutes: tell the judge what quality means in this community — it scores like you would.
            </span>
          </span>
          <span className="chip" style={{ background: 'color-mix(in oklab, var(--accent-2) 20%, transparent)', color: 'var(--accent-2)' }}>Set up →</span>
        </a>
      )}

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat value={stats.members} label="Members" />
        <Stat value={stats.active7d} label="Active · 7d" />
        <Stat value={stats.avgScore} label="Avg score" />
        <Stat value={stats.contributions30d} label="Contributions · 30d" />
        <Stat value={stats.optedOut} label="Opted out" />
        <Stat value={stats.pendingFlags} label="Pending flags" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px,1fr))', gap: 12, marginBottom: 24 }}>
        {links.map((l) => (
          <a key={l.href} href={`/dashboard/${params.serverId}/admin/${l.href}`} className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{l.label}</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 4 }}>{l.desc}</div>
          </a>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.4fr)', gap: 20, alignItems: 'start' }}>
        <div className="card">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Top contributors</div>
          {top.length === 0 ? <div style={{ color: 'var(--text-3)', fontSize: 13 }}>No data yet.</div> : top.map((r) => (
            <div key={r.serverMemberId} className="row-between" style={{ padding: '8px 0' }}>
              <span style={{ fontSize: 14 }}><b className="mono" style={{ color: 'var(--text-3)', marginRight: 8 }}>{r.rank}</b>{r.username}</span>
              <span className="mono" style={{ fontWeight: 600 }}>{r.score}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Recent score events</div>
          {events.length === 0 ? <div style={{ color: 'var(--text-3)', fontSize: 13 }}>No score events recorded yet.</div> : events.map((e, i) => (
            <div key={i} className="row-between" style={{ padding: '7px 0', fontSize: 13 }}>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <span className="mono" style={{ color: e.delta >= 0 ? 'var(--good)' : 'var(--bad)', marginRight: 8 }}>{e.delta >= 0 ? '+' : ''}{e.delta}</span>
                {e.username} <span style={{ color: 'var(--text-3)' }}>· {e.reason ?? e.component}</span>
              </span>
              <span style={{ color: 'var(--text-3)', flex: 'none' }}>{relativeTime(e.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}
