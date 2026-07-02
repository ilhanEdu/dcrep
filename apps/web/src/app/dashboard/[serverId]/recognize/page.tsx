/**
 * Recognize — the admin's headline outcome, front and center: who to promote
 * (mod candidates), who to re-engage (quiet regulars), and who to welcome
 * (rising newcomers). All three lists derive from signals dcRep already
 * tracks; this page just says the quiet part out loud.
 */

import { db, getRecognizeLists, type RecognizeRow } from '@dcrep/db';
import { requireMod } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { Avatar } from '@/components/ui/Avatar';
import { TierChip } from '@/components/ui/TierChip';

export const dynamic = 'force-dynamic';

export default async function RecognizePage({ params }: { params: { serverId: string } }) {
  const access = await requireMod(params.serverId);
  const { modCandidates, atRisk, rising } = await getRecognizeLists(db, access.server.id);

  return (
    <main className="page">
      <ServerNav
        serverId={params.serverId}
        serverName={access.server.name}
        active="recognize"
        isMod={access.isMod}
        isAdmin={access.isAdmin}
      />

      <div style={{ marginBottom: 22 }}>
        <h1 className="display" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>
          Recognize
        </h1>
        <p style={{ color: 'var(--text-2)', marginTop: 6, maxWidth: 640, lineHeight: 1.55 }}>
          Your community, sorted: members worth promoting, members worth checking in on, and
          newcomers worth welcoming — based on contribution quality, peer trust, and consistency.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, alignItems: 'start' }}>
        <RecognizeList
          title="🛡️ Mod candidates"
          hint="Trusted+ members, active in the last 2 weeks, clean record — ranked by peer endorsements (90d), then score."
          rows={modCandidates}
          metricLabel={(m) => `${m} endorsement${m === 1 ? '' : 's'}`}
          empty="No members meet the bar yet — candidates appear once members reach the Trusted tier with a clean record."
          serverId={params.serverId}
        />
        <RecognizeList
          title="🕯️ Worth checking in on"
          hint="Regular+ members who've gone quiet for 14+ days. A ping from a mod is often all it takes."
          rows={atRisk}
          metricLabel={(m) => `quiet ${m}d`}
          empty="Nobody's drifting — all of your established members have been active recently."
          serverId={params.serverId}
        />
        <RecognizeList
          title="🌱 Rising newcomers"
          hint="Tracked for under 30 days and already contributing like regulars. Worth a public welcome."
          rows={rising}
          metricLabel={(m) => `day ${m}`}
          empty="No standout newcomers yet — they'll show up here as new members start contributing."
          serverId={params.serverId}
        />
      </div>
    </main>
  );
}

function RecognizeList({
  title,
  hint,
  rows,
  metricLabel,
  empty,
  serverId,
}: {
  title: string;
  hint: string;
  rows: RecognizeRow[];
  metricLabel: (metric: number) => string;
  empty: string;
  serverId: string;
}) {
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{title}</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 4, lineHeight: 1.5 }}>{hint}</div>
      </div>
      {rows.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--text-2)', padding: '14px 0', lineHeight: 1.5 }}>{empty}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {rows.map((r) => (
            <div
              key={r.serverMemberId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '9px 10px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <Avatar id={r.discordUserId} username={r.username} avatar={r.avatar} size={34} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <a href={`/u/${r.discordUserId}`}
                  style={{ fontSize: 13.5, fontWeight: 600, color: 'inherit', textDecoration: 'none', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.username}
                </a>
                <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>
                  {metricLabel(r.metric)} ·{' '}
                  <a href={`/dashboard/${serverId}/mod/insight/${r.serverMemberId}`}
                    style={{ color: 'var(--accent-2)', textDecoration: 'none' }}>✨ AI insight</a>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
                <TierChip tier={r.tier} />
                <span className="mono" style={{ fontSize: 13, fontWeight: 600 }}>{r.score}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
