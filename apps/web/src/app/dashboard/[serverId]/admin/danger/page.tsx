/**
 * Danger zone (§5.16) — score reset (with auto-export reminder) and dcRep
 * removal guidance.
 */

import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { DangerControls } from './DangerControls';

export const dynamic = 'force-dynamic';

export default async function DangerPage({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);

  return (
    <main className="page" style={{ maxWidth: 720 }}>
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="admin" isMod={access.isMod} isAdmin={access.isAdmin} />
      <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px' }}>Danger zone</h2>
      <p style={{ color: 'var(--text-3)', marginTop: 0, marginBottom: 20 }}>Irreversible actions. Export your data first.</p>

      <DangerControls serverId={params.serverId} serverName={access.server.name} />

      <div className="card" style={{ marginTop: 20 }}>
        <div className="eyebrow" style={{ marginBottom: 10 }}>Remove dcRep</div>
        <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 0 }}>
          To fully remove dcRep, kick the bot from your Discord server. Reputation data is retained for 30 days (so you
          can re-add and restore), then permanently deleted per the retention policy.
        </p>
      </div>
    </main>
  );
}
