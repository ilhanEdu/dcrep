/**
 * Reports (§5.11) — weekly snapshot + mod activity log. The snapshot summarizes
 * server health; the activity log lists recent mod/admin audit entries.
 */

import { db, getAuditLog, getLeaderboard, getServerStats } from '@dcrep/db';
import { requireMod } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { AUDIT_LABELS, relativeTime } from '@/lib/display';

export const dynamic = 'force-dynamic';

const MOD_ACTIONS = new Set(['flag_confirmed', 'flag_dismissed', 'manual_penalty', 'penalty_reversed', 'mod_endorse']);

export default async function ReportsPage({ params }: { params: { serverId: string } }) {
  const access = await requireMod(params.serverId);
  const [stats, top, audit] = await Promise.all([
    getServerStats(db, access.server.id),
    getLeaderboard(db, access.server.id, 'top', 5),
    getAuditLog(db, access.server.id, 100),
  ]);
  const modActivity = audit.filter((a) => MOD_ACTIONS.has(a.action)).slice(0, 30);

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="mod" isMod={access.isMod} isAdmin={access.isAdmin} />

      <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: '0 0 16px' }}>Weekly report</h2>
      <div className="stat-grid" style={{ marginBottom: 24 }}>
        <Stat value={stats.members} label="Members" />
        <Stat value={stats.active7d} label="Active · 7d" />
        <Stat value={stats.contributions30d} label="Contributions · 30d" />
        <Stat value={stats.avgScore} label="Avg score" />
        <Stat value={stats.pendingFlags} label="Pending flags" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 20, alignItems: 'start' }}>
        <div className="card">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Top contributors</div>
          {top.length === 0 ? (
            <div style={{ color: 'var(--text-3)', fontSize: 13 }}>No data yet.</div>
          ) : (
            top.map((r) => (
              <div key={r.serverMemberId} className="row-between" style={{ padding: '8px 0' }}>
                <span style={{ fontSize: 14 }}><b className="mono" style={{ color: 'var(--text-3)', marginRight: 8 }}>{r.rank}</b>{r.username}</span>
                <span className="mono" style={{ fontWeight: 600 }}>{r.score}</span>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Mod activity</div>
          {modActivity.length === 0 ? (
            <div style={{ color: 'var(--text-3)', fontSize: 13 }}>No recent moderation actions.</div>
          ) : (
            modActivity.map((a) => (
              <div key={a.id} className="row-between" style={{ padding: '8px 0', fontSize: 13 }}>
                <span>{AUDIT_LABELS[a.action] ?? a.action} {a.actor && <span style={{ color: 'var(--text-3)' }}>· {a.actor}</span>}</span>
                <span style={{ color: 'var(--text-3)' }}>{relativeTime(a.createdAt)}</span>
              </div>
            ))
          )}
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
