'use client';

import { useState, useTransition } from 'react';
import { resetScores } from '../actions';

/** Destructive admin actions with a typed-confirmation guard. */
export function DangerControls({ serverId, serverName }: { serverId: string; serverName: string }) {
  const [confirm, setConfirm] = useState('');
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const armed = confirm.trim() === serverName;

  return (
    <div className="card" style={{ borderColor: 'color-mix(in oklab, var(--bad) 40%, var(--border))' }}>
      <div className="eyebrow" style={{ color: 'var(--bad)', marginBottom: 10 }}>Reset all scores</div>
      <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 0 }}>
        This sets every member&apos;s score back to zero (Observer). It runs after a <b>24-hour delay</b> — export your
        data first (Settings → Download CSV). Current standings and roles will be recalculated from scratch. This
        cannot be undone.
      </p>
      <p style={{ fontSize: 13, color: 'var(--text-3)' }}>
        Type the server name <b style={{ color: 'var(--text)' }}>{serverName}</b> to confirm.
      </p>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', maxWidth: 460 }}>
        <input type="text" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={serverName} />
        <button
          className="btn btn-danger"
          disabled={!armed || pending || done}
          onClick={() => start(async () => { await resetScores(serverId); setDone(true); })}
          style={{ flex: 'none' }}
        >
          {done ? 'Scheduled' : pending ? 'Scheduling…' : 'Schedule reset'}
        </button>
      </div>
      {done && <div style={{ fontSize: 13, color: 'var(--good)', marginTop: 10 }}>Reset scheduled — runs in 24 hours.</div>}
    </div>
  );
}
