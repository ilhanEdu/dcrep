/**
 * Audit log (§5.15) — immutable history of every admin/mod action.
 */

import { db, getAuditLog } from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { AUDIT_LABELS, relativeTime } from '@/lib/display';

export const dynamic = 'force-dynamic';

export default async function AuditPage({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);
  const entries = await getAuditLog(db, access.server.id, 200);

  return (
    <main className="page" style={{ maxWidth: 820 }}>
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="admin" isMod={access.isMod} isAdmin={access.isAdmin} />
      <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: '0 0 18px' }}>Audit log</h2>

      <div className="card" style={{ padding: 8 }}>
        {entries.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)', fontSize: 14 }}>No actions logged yet.</div>
        ) : (
          entries.map((a) => (
            <div key={a.id} className="row-between" style={{ padding: '11px 14px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{AUDIT_LABELS[a.action] ?? a.action}</div>
                <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                  {a.actor ?? 'System'}
                  {Object.keys(a.details as object).length > 0 && (
                    <span className="mono"> · {JSON.stringify(a.details)}</span>
                  )}
                </div>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-3)', flex: 'none' }}>{relativeTime(a.createdAt)}</span>
            </div>
          ))
        )}
      </div>
    </main>
  );
}
