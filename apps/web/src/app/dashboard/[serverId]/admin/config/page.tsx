/**
 * Server config (§5.13) — scoring weights, decay rate, leaderboard visibility,
 * plus a read-only view of channel-type assignments and the tier ladder
 * (edited in the setup wizard / via the bot).
 */

import { db, getServerConfig } from '@dcrep/db';
import { DEFAULT_TIERS } from '@dcrep/shared';
import { requireAdmin } from '@/lib/session';
import { ServerNav } from '@/components/ServerNav';
import { ConfigForm } from './ConfigForm';
import { saveConfig } from '../actions';

export const dynamic = 'force-dynamic';

export default async function ConfigPage({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);
  const cfg = await getServerConfig(db, access.server.id);

  const weights = (cfg?.config.weights as { Q: number; V: number; I: number; C: number }) ?? { Q: 35, V: 30, I: 20, C: 15 };
  const decayPerDay = (cfg?.config.decayPerDay as number) ?? 2;
  const leaderboardPublic = cfg?.leaderboardPublic ?? true;
  const channels = cfg?.channels ?? [];
  const tiers = cfg?.tiers ?? [];

  return (
    <main className="page" style={{ maxWidth: 820 }}>
      <ServerNav serverId={params.serverId} serverName={access.server.name} active="admin" isMod={access.isMod} isAdmin={access.isAdmin} />
      <h2 className="display" style={{ fontSize: 22, fontWeight: 700, margin: '0 0 18px' }}>Server configuration</h2>

      <ConfigForm serverId={params.serverId} initial={{ weights, decayPerDay, leaderboardPublic }} save={saveConfig} />

      <section className="card" style={{ marginTop: 20 }}>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Channel types ({channels.length})</div>
        {channels.length === 0 ? (
          <div style={{ color: 'var(--text-3)', fontSize: 13 }}>
            No channel overrides yet — run the setup wizard to assign channel types.{' '}
            <a className="navlink" style={{ padding: 0, color: 'var(--accent-2)' }} href={`/setup/${params.serverId}`}>Open setup →</a>
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {channels.map((c) => (
              <span key={c.id} className="chip chip-muted">#{c.channelDiscordId.slice(0, 6)} · {c.channelType}</span>
            ))}
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <div className="eyebrow" style={{ marginBottom: 14 }}>Tier ladder</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {DEFAULT_TIERS.map((t) => {
            const override = tiers.find((tc) => tc.tierNumber === t.level);
            return (
              <div key={t.tier} className="row-between" style={{ fontSize: 13.5, padding: '4px 0' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="dot" style={{ color: t.color }} /> {t.label}
                </span>
                <span className="mono" style={{ color: 'var(--text-3)' }}>
                  {override?.minScore ?? t.minScore}+ {override?.discordRoleId ? `· role ${override.discordRoleId.slice(0, 6)}` : ''}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
