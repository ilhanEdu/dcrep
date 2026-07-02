'use client';

import { useState } from 'react';

const box: React.CSSProperties = {
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'transparent',
  color: 'var(--text)',
  fontSize: 14,
  width: '100%',
};

export function WaitlistForm() {
  // `website` is a honeypot — hidden from humans, bots auto-fill it.
  const [f, setF] = useState({ discord: '', server: '', email: '', note: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(f),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) setDone(true);
      else setError(d.error ?? 'Something went wrong. Try again.');
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card" style={{ padding: 36, textAlign: 'center' }}>
        <div style={{ fontSize: 30, marginBottom: 8 }}>✅</div>
        <h2 className="display" style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>You&apos;re on the list</h2>
        <p style={{ color: 'var(--text-2)', marginTop: 10, lineHeight: 1.6 }}>
          Thanks — we review every request personally and reach out as we open up
          access. Keep an eye on your Discord DMs.
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 28 }}>
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }}
        value={f.website}
        onChange={(e) => setF({ ...f, website: e.target.value })}
      />
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Discord handle</span>
        <input style={box} placeholder="yourname" value={f.discord} onChange={(e) => setF({ ...f, discord: e.target.value })} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Community / server</span>
        <input style={box} placeholder="The name of your Discord community" value={f.server} onChange={(e) => setF({ ...f, server: e.target.value })} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Email <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span></span>
        <input style={box} type="email" placeholder="you@example.com" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Anything we should know? <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span></span>
        <textarea style={{ ...box, minHeight: 80, resize: 'vertical' }} placeholder="Roughly how big is your community? What are you hoping dcRep does for it?" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </label>
      {error && <div style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</div>}
      <button className="btn btn-primary" disabled={busy} onClick={submit} style={{ alignSelf: 'flex-start', padding: '11px 24px' }}>
        {busy ? 'Sending…' : 'Request access'}
      </button>
    </div>
  );
}
