'use client';

/**
 * 5-step setup wizard (§5.17): channel types → role mapping → weights review →
 * announcement channel → finish. Collects everything client-side, then commits
 * via the saveSetup server action.
 */

import { useState, useTransition } from 'react';
import type { SetupInput } from './actions';

interface Channel { id: string; name: string }
interface Role { id: string; name: string }
export interface TierRow { tier: string; level: number; label: string; minScore: number; color: string }

const CHANNEL_TYPES = ['general', 'help', 'showcase', 'discussion', 'resources', 'announcements', 'burst_allowed', 'excluded'];
const STEPS = ['Channels', 'Roles', 'Weights', 'Announcements', 'Finish'];

export function SetupWizard({
  serverId,
  channels,
  roles,
  tiers,
  save,
}: {
  serverId: string;
  channels: Channel[];
  roles: Role[];
  tiers: TierRow[];
  save: (serverId: string, input: SetupInput) => Promise<void>;
}) {
  const [step, setStep] = useState(0);
  const [channelTypes, setChannelTypes] = useState<Record<string, string>>({});
  const [tierRoles, setTierRoles] = useState<Record<number, string>>({});
  const [announce, setAnnounce] = useState<string>('');
  const [pending, start] = useTransition();

  function finish() {
    const input: SetupInput = {
      channels: Object.entries(channelTypes).map(([channelDiscordId, channelType]) => ({ channelDiscordId, channelType })),
      tiers: tiers.map((t) => ({ tierNumber: t.level, minScore: t.minScore, discordRoleId: tierRoles[t.level] || null })),
      announcementChannelId: announce || null,
    };
    start(async () => { await save(serverId, input); });
  }

  return (
    <div>
      <div className="tabs" style={{ marginBottom: 24 }}>
        {STEPS.map((s, i) => (
          <span key={s} className="tab" aria-current={i === step ? 'page' : undefined} style={{ cursor: 'default' }}>
            {i + 1}. {s}
          </span>
        ))}
      </div>

      {step === 0 && (
        <Card title="Assign channel types" hint="Tell dcRep what each channel is for. Help/showcase channels reward substance; off-topic channels can be set to burst-allowed or excluded.">
          {channels.length === 0 ? (
            <Empty>No channels found — make sure the bot has access, then refresh.</Empty>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
              {channels.map((c) => (
                <div key={c.id} className="row-between">
                  <span style={{ fontSize: 14 }}>#{c.name}</span>
                  <select
                    value={channelTypes[c.id] ?? 'general'}
                    onChange={(e) => setChannelTypes((m) => ({ ...m, [c.id]: e.target.value }))}
                    style={{ maxWidth: 200 }}
                  >
                    {CHANNEL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {step === 1 && (
        <Card title="Map tiers to roles" hint="When a member reaches a tier, dcRep assigns the mapped Discord role. Leave blank to skip.">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tiers.map((t) => (
              <div key={t.tier} className="row-between">
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                  <span className="dot" style={{ color: t.color }} /> {t.label} <span style={{ color: 'var(--text-3)' }}>({t.minScore}+)</span>
                </span>
                <select value={tierRoles[t.level] ?? ''} onChange={(e) => setTierRoles((m) => ({ ...m, [t.level]: e.target.value }))} style={{ maxWidth: 200 }}>
                  <option value="">— none —</option>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
            ))}
          </div>
          <div
            style={{
              marginTop: 14,
              padding: '10px 12px',
              borderRadius: 8,
              fontSize: 13,
              color: 'var(--text-2)',
              background: 'var(--surface-2)',
              border: '1px solid color-mix(in oklab, var(--warn) 35%, var(--border))',
            }}
          >
            ⚠️ In <strong>Server Settings → Roles</strong>, drag the <strong>dcRep</strong> role
            <em> above</em> every role you map here. Discord only lets the bot assign roles ranked
            below its own — mappings above it are skipped silently.
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card title="Scoring weights" hint="dcRep ships with balanced defaults. You can fine-tune these later in Admin → Config.">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
            {[['Quality', 35], ['Validation', 30], ['Impact', 20], ['Consistency', 15]].map(([name, w]) => (
              <div key={name as string} className="stat">
                <div className="stat-value">{w}%</div>
                <div className="stat-label">{name}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card title="Announcement channel" hint="Where dcRep posts weekly leaderboard summaries and tier milestones. Optional.">
          <select value={announce} onChange={(e) => setAnnounce(e.target.value)} style={{ maxWidth: 280 }}>
            <option value="">— none —</option>
            {channels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
          </select>
        </Card>
      )}

      {step === 4 && (
        <Card title="You're all set" hint="dcRep will start scoring contributions immediately. Founding members earn reputation as they participate.">
          <ul style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.7 }}>
            <li>{Object.keys(channelTypes).length} channel(s) configured</li>
            <li>{Object.values(tierRoles).filter(Boolean).length} tier role mapping(s)</li>
            <li>Announcement channel: {announce ? `#${channels.find((c) => c.id === announce)?.name}` : 'none'}</li>
          </ul>
        </Card>
      )}

      <div className="row-between" style={{ marginTop: 24 }}>
        <button className="btn btn-ghost" disabled={step === 0 || pending} onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</button>
        {step < STEPS.length - 1 ? (
          <button className="btn btn-primary" onClick={() => setStep((s) => s + 1)}>Continue</button>
        ) : (
          <button className="btn btn-primary" disabled={pending} onClick={finish}>{pending ? 'Finishing…' : 'Finish setup'}</button>
        )}
      </div>
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <div className="display" style={{ fontSize: 18, fontWeight: 700 }}>{title}</div>
      <p style={{ fontSize: 13, color: 'var(--text-3)', margin: '6px 0 18px' }}>{hint}</p>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div style={{ color: 'var(--text-3)', fontSize: 13 }}>{children}</div>;
}
