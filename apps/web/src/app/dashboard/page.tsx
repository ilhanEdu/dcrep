/**
 * Member dashboard home (§5.5) — the user's dcRep servers + their standing in
 * each. Picks a server to drill into; links to public profile + settings.
 */

import { db, getMemberServers } from '@dcrep/db';
import { requireUser } from '@/lib/session';
import { inviteUrl } from '@/lib/discord';
import { inviteHref } from '@/lib/waitlist';
import { TierChip } from '@/components/ui/TierChip';
import { tierColorVar } from '@/lib/display';

export const dynamic = 'force-dynamic';

export default async function DashboardHome() {
  const session = await requireUser();
  const servers = await getMemberServers(db, session.user.id);

  return (
    <main className="page">
      <header style={{ marginBottom: 24 }}>
        <div className="eyebrow">Dashboard</div>
        <h1 className="display" style={{ fontSize: 30, fontWeight: 700, margin: '6px 0 0' }}>
          Welcome back, {session.user.username || 'there'}
        </h1>
        <p style={{ color: 'var(--text-3)', marginTop: 6 }}>Your reputation across dcRep communities.</p>
      </header>

      {servers.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <div className="display" style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>No servers yet</div>
          <p style={{ color: 'var(--text-2)', marginBottom: 8, maxWidth: 460, marginInline: 'auto' }}>
            You&apos;re not being tracked in any dcRep community yet.
          </p>
          <p style={{ color: 'var(--text-3)', fontSize: 13.5, marginBottom: 20, maxWidth: 460, marginInline: 'auto' }}>
            Already added dcRep to a server? Run <strong>/profile</strong> there once and it&apos;ll
            show up here. Otherwise, invite it below.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a className="btn btn-primary" href={inviteHref(inviteUrl())}>Add dcRep to a server</a>
            <a className="btn btn-ghost" href="/docs/quickstart">Read the setup guide</a>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
          {servers.map((s) => (
            <a key={s.serverId} href={`/dashboard/${s.serverId}`} className="card" style={{ display: 'block' }}>
              <div className="row-between" style={{ marginBottom: 14 }}>
                <div className="display" style={{ fontSize: 18, fontWeight: 700 }}>{s.name}</div>
                <TierChip tier={s.tier} />
              </div>
              <div className="mono" style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontSize: 40, fontWeight: 600, lineHeight: 1, color: tierColorVar(s.tier) }}>{s.score}</span>
                <span style={{ fontSize: 14, color: 'var(--text-3)' }}>/1000</span>
              </div>
              {s.optedOut && <div style={{ fontSize: 12, color: 'var(--warn)', marginTop: 10 }}>You&apos;ve opted out here</div>}
            </a>
          ))}
        </div>
      )}
    </main>
  );
}
