/**
 * Flags review (§5.9) — full flag list filterable by status, with evidence and
 * confirm/dismiss actions on pending flags.
 */

import { db, getFlags } from '@dcrep/db';
import { requireMod } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { FlagActions } from '../FlagActions';
import { flagMeta, relativeTime } from '@/lib/display';
import { hasFeature } from '@/lib/plan';
import { FeatureUpsell } from '@/components/FeatureUpsell';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'confirmed', 'dismissed'] as const;

export default async function FlagsPage({
  params,
  searchParams,
}: {
  params: { serverId: string };
  searchParams: { status?: string };
}) {
  const access = await requireMod(params.serverId);
  const allowed = await hasFeature(access.server.id, 'antiGamingDashboard');
  const status = (STATUSES as readonly string[]).includes(searchParams.status ?? '')
    ? (searchParams.status as (typeof STATUSES)[number])
    : 'pending';
  const flags = allowed ? await getFlags(db, access.server.id, status) : [];

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="mod" isMod={access.isMod} isAdmin={access.isAdmin} />
      {!allowed && <FeatureUpsell serverId={params.serverId} feature="Anti-gaming dashboard" />}
      {allowed && (
      <>
      <div className="row-between" style={{ marginBottom: 18 }}>
        <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Anti-gaming flags</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {STATUSES.map((s) => (
            <a
              key={s}
              href={`/dashboard/${params.serverId}/mod/flags?status=${s}`}
              className="chip"
              style={s === status ? { background: 'var(--accent-soft)', color: 'var(--accent-2)' } : { background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border)', fontWeight: 600 }}
            >
              {s[0]!.toUpperCase() + s.slice(1)}
            </a>
          ))}
        </div>
      </div>

      {flags.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-2)' }}>No {status} flags.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {flags.map((f) => {
            const meta = flagMeta(f.flagType);
            const involved = (f.involvedMemberIds as string[]) ?? [];
            return (
              <div key={f.id} className="card">
                <div className="row-between" style={{ flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="chip" style={{ background: `color-mix(in oklab, ${meta.color} 16%, transparent)`, color: meta.color }}>{meta.label}</span>
                    <span style={{ fontSize: 12.5, color: 'var(--text-3)' }}>{involved.length} member(s) · {relativeTime(f.createdAt)}</span>
                  </div>
                  {status === 'pending' && <FlagActions serverId={params.serverId} flagId={f.id} />}
                </div>
                <pre style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--text-2)', fontFamily: 'var(--font-mono)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {JSON.stringify(f.evidence, null, 2)}
                </pre>
              </div>
            );
          })}
        </div>
      )}
      </>
      )}
    </main>
  );
}
