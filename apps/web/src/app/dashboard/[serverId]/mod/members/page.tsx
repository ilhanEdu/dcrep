/**
 * Member browser (§5.10) — search members, view standing + profile link.
 */

import { db, searchMembers } from '@dcrep/db';
import { requireMod } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { TierChip } from '@/components/ui/TierChip';
import { avatarStyle, initials, relativeTime } from '@/lib/display';

export const dynamic = 'force-dynamic';

export default async function MembersPage({
  params,
  searchParams,
}: {
  params: { serverId: string };
  searchParams: { q?: string };
}) {
  const access = await requireMod(params.serverId);
  const q = searchParams.q ?? '';
  const rows = await searchMembers(db, access.server.id, q, 60);

  return (
    <main className="page">
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="mod" isMod={access.isMod} isAdmin={access.isAdmin} />

      <form style={{ marginBottom: 18, maxWidth: 360 }}>
        <input type="text" name="q" defaultValue={q} placeholder="Search members by username…" aria-label="Search members" />
      </form>

      <div className="card" style={{ padding: 8 }}>
        {rows.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)', fontSize: 14 }}>No members found.</div>
        ) : (
          rows.map((m) => (
            <a
              key={m.serverMemberId}
              href={`/u/${m.discordUserId}?server=${access.server.id}`}
              className="row-between"
              style={{ padding: '12px 14px', borderRadius: 'var(--radius-md)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <span className="display" style={{ width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flex: 'none', ...avatarStyle(m.discordUserId) }}>
                  {initials(m.username)}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center' }}>
                    {m.username}
                    {m.isAdmin && <span style={{ fontSize: 10, color: 'var(--accent-2)' }}>ADMIN</span>}
                    {m.isMod && !m.isAdmin && <span style={{ fontSize: 10, color: 'var(--accent-2)' }}>MOD</span>}
                    {m.optedOut && <span style={{ fontSize: 10, color: 'var(--warn)' }}>OPTED OUT</span>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Active {relativeTime(m.lastActive)}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <TierChip tier={m.tier} />
                <span className="mono" style={{ fontSize: 15, fontWeight: 600, width: 50, textAlign: 'right' }}>{m.score}</span>
              </div>
            </a>
          ))
        )}
      </div>
    </main>
  );
}
