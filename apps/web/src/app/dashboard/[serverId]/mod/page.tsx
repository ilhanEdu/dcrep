/**
 * Mod home (§5.8) — pending anti-gaming flags queue + quick stats.
 */

import { db, getFlagCounts, getFlags, getServerStats } from '@dcrep/db';
import { requireMod } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { FlagActions } from './FlagActions';
import { flagMeta, relativeTime } from '@/lib/display';

export const dynamic = 'force-dynamic';

export default async function ModHome({ params }: { params: { serverId: string } }) {
  const access = await requireMod(params.serverId);
  const [counts, stats, pending] = await Promise.all([
    getFlagCounts(db, access.server.id),
    getServerStats(db, access.server.id),
    getFlags(db, access.server.id, 'pending'),
  ]);

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="mod" isMod={access.isMod} isAdmin={access.isAdmin} />

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat value={counts.pending} label="Pending flags" />
        <Stat value={counts.confirmed} label="Confirmed" />
        <Stat value={stats.members} label="Members" />
        <Stat value={stats.active7d} label="Active · 7d" />
      </div>

      <div className="row-between" style={{ marginBottom: 14 }}>
        <div className="eyebrow">Review queue</div>
        <a className="navlink" href={`/dashboard/${params.serverId}/mod/flags`}>View all flags →</a>
      </div>

      {pending.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-2)' }}>✅ The queue is clear. No flags awaiting review.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {pending.slice(0, 10).map((f) => {
            const meta = flagMeta(f.flagType);
            const involved = (f.involvedMemberIds as string[]) ?? [];
            return (
              <div key={f.id} className="card row-between" style={{ flexWrap: 'wrap', gap: 14 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="chip" style={{ background: `color-mix(in oklab, ${meta.color} 16%, transparent)`, color: meta.color }}>{meta.label}</span>
                    <span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>{involved.length} member(s) · {relativeTime(f.createdAt)}</span>
                  </div>
                  <pre style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-2)', fontFamily: 'var(--font-mono)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {JSON.stringify(f.evidence, null, 2)}
                  </pre>
                </div>
                <FlagActions serverId={params.serverId} flagId={f.id} />
              </div>
            );
          })}
        </div>
      )}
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
