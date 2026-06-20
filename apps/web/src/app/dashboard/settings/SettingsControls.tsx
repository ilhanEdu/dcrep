'use client';

/**
 * Client controls for the settings page. Server actions are passed in as props
 * from the (server) page so this island stays free of direct DB access.
 */

import { useState, useTransition } from 'react';
import { Toggle } from '@/components/ui/Toggle';

interface ServerSetting {
  serverId: string;
  name: string;
  optedOut: boolean;
  vacationMode: boolean;
}

const NOTIF_TYPES = [
  { key: 'tier_change', label: 'Tier changes' },
  { key: 'endorsement', label: 'New endorsements' },
  { key: 'penalty', label: 'Penalties' },
  { key: 'appeal_update', label: 'Appeal updates' },
  { key: 'badge_earned', label: 'Badges earned' },
];

export function SettingsControls({
  servers,
  notifPrefs,
  deletionRequested,
  actions,
}: {
  servers: ServerSetting[];
  notifPrefs: Record<string, boolean>;
  deletionRequested: boolean;
  actions: {
    togglePrivacy: (serverId: string, optedOut: boolean) => Promise<void>;
    toggleVacation: (serverId: string, vacation: boolean) => Promise<void>;
    saveNotifPrefs: (prefs: Record<string, boolean>) => Promise<void>;
    requestDeletion: () => Promise<void>;
  };
}) {
  const [prefs, setPrefs] = useState<Record<string, boolean>>(notifPrefs);
  const [savingPrefs, startPrefs] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [requested, setRequested] = useState(deletionRequested);

  function setPref(key: string, value: boolean) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    startPrefs(async () => { await actions.saveNotifPrefs(next); });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="card">
        <div className="eyebrow" style={{ marginBottom: 6 }}>Privacy &amp; presence</div>
        {servers.length === 0 ? (
          <div style={{ color: 'var(--text-3)', fontSize: 13, paddingTop: 8 }}>Join a dcRep server to manage per-server settings.</div>
        ) : (
          servers.map((s) => (
            <div key={s.serverId} style={{ borderTop: '1px solid var(--border)', marginTop: 8, paddingTop: 4 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-2)', marginTop: 8 }}>{s.name}</div>
              <Toggle
                label="Opt out of reputation"
                hint="Hide your profile and exclude you from leaderboards & scoring."
                checked={s.optedOut}
                onToggle={(v) => actions.togglePrivacy(s.serverId, v)}
              />
              <Toggle
                label="Vacation mode"
                hint="Pause score decay while you're away."
                checked={s.vacationMode}
                onToggle={(v) => actions.toggleVacation(s.serverId, v)}
              />
            </div>
          ))
        )}
      </section>

      <section className="card">
        <div className="eyebrow" style={{ marginBottom: 6 }}>
          Notifications {savingPrefs && <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>· saving…</span>}
        </div>
        {NOTIF_TYPES.map((n) => (
          <Toggle key={n.key} label={n.label} checked={prefs[n.key] ?? true} onToggle={(v) => setPref(n.key, v)} />
        ))}
      </section>

      <section className="card">
        <div className="eyebrow" style={{ marginBottom: 12 }}>Your data</div>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 14, color: 'var(--text-2)' }}>Export everything dcRep has stored about you.</div>
          <a className="btn btn-ghost" href="/api/export">Download CSV</a>
        </div>
        <div className="row-between">
          <div style={{ fontSize: 14, color: 'var(--text-2)' }}>
            {requested ? 'Deletion requested — your data will be purged within 30 days.' : 'Request deletion of all your dcRep data.'}
          </div>
          <button
            className="btn btn-danger"
            disabled={deleting || requested}
            onClick={() => startDelete(async () => { await actions.requestDeletion(); setRequested(true); })}
          >
            {requested ? 'Requested' : 'Request deletion'}
          </button>
        </div>
      </section>
    </div>
  );
}
