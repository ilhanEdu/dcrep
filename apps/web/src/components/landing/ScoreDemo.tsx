'use client';

import { useEffect, useState } from 'react';

const SAMPLES = [
  { id: 'low', label: 'Low-effort', text: 'gm' },
  { id: 'question', label: 'A question', text: 'anyone know why my bot keeps disconnecting?' },
  {
    id: 'resource',
    label: 'A resource',
    text: 'Great write-up on Postgres indexing — covers query plans, partial indexes, and fixing N+1s in detail: https://example.com/pg-indexing',
  },
  {
    id: 'answer',
    label: 'A real answer',
    text: "You're not awaiting the promise. Fix it like this:\n```js\nconst user = await fetchUser(id);\n```\n1. await the call\n2. wrap it in try/catch\nThat clears the race condition.",
  },
];

/** Analyze a message the way dcRep's Quality component does. */
function analyze(text: string) {
  const len = text.trim().length;
  const hasCode = /```|`[^`]+`/.test(text);
  const hasLink = /https?:\/\//.test(text);
  const hasSteps = /(^|\n)\s*(\d+\.|[-*•])\s/.test(text);
  const lowEffort = len < 12 && !hasCode && !hasLink;

  const lenPts = Math.min(40, Math.round((len / 90) * 40));
  const signals = [
    { label: `${len} chars`, on: len >= 80, pts: lenPts },
    { label: 'Code block', on: hasCode, pts: hasCode ? 28 : 0 },
    { label: 'Link / source', on: hasLink, pts: hasLink ? 16 : 0 },
    { label: 'Steps / list', on: hasSteps, pts: hasSteps ? 16 : 0 },
  ];
  if (lowEffort) signals.push({ label: 'Low-effort pattern', on: true, pts: -20 });

  const q = Math.max(0, Math.min(100, signals.reduce((s, x) => s + x.pts, 0)));
  return { signals, q };
}

export function ScoreDemo() {
  const [active, setActive] = useState('answer');
  const [fill, setFill] = useState(0);
  const sample = SAMPLES.find((s) => s.id === active)!;
  const { signals, q } = analyze(sample.text);

  // Re-animate the bar whenever the selected sample changes.
  useEffect(() => {
    setFill(0);
    const t = setTimeout(() => setFill(q), 60);
    return () => clearTimeout(t);
  }, [active, q]);

  return (
    <div className="glass-card" style={{ padding: 0, overflow: 'hidden', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,0.9fr)' }}>
      {/* Left: the message + selector */}
      <div style={{ padding: 24, borderRight: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 16 }}>
          {SAMPLES.map((s) => (
            <button
              key={s.id}
              onClick={() => setActive(s.id)}
              className="chip"
              style={
                s.id === active
                  ? { background: 'var(--accent-soft)', color: 'var(--accent-2)', border: '1px solid transparent', cursor: 'pointer' }
                  : { background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border)', fontWeight: 600, cursor: 'pointer' }
              }
            >
              {s.label}
            </button>
          ))}
        </div>
        {/* Discord-style message */}
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ width: 38, height: 38, borderRadius: '50%', flex: 'none', background: 'linear-gradient(135deg,#5865f2,#8b5cf6)' }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}>
              member <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: 11.5 }}>today</span>
            </div>
            <div style={{ fontSize: 14, color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{sample.text}</div>
          </div>
        </div>
      </div>

      {/* Right: dcRep's read */}
      <div style={{ padding: 24, background: 'color-mix(in oklab, var(--surface-2) 60%, transparent)' }}>
        <div className="eyebrow" style={{ marginBottom: 12 }}>dcRep reads it as</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
          <span className="mono" style={{ fontSize: 38, fontWeight: 700, lineHeight: 1, color: 'var(--accent-2)' }}>{Math.round(fill)}</span>
          <span className="mono" style={{ fontSize: 13, color: 'var(--text-3)' }}>/100 Quality</span>
        </div>
        <span className="qbar" style={{ display: 'block', marginBottom: 18 }}>
          <span style={{ width: `${fill}%`, background: 'linear-gradient(90deg, var(--accent), var(--accent-2))' }} />
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {signals.map((s) => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13 }}>
              <span style={{ color: s.on ? (s.pts < 0 ? 'var(--bad)' : 'var(--good)') : 'var(--text-3)', fontSize: 13 }}>
                {s.on ? (s.pts < 0 ? '✕' : '✓') : '○'}
              </span>
              <span style={{ flex: 1, color: s.on ? 'var(--text-2)' : 'var(--text-3)' }}>{s.label}</span>
              <span className="mono" style={{ color: s.pts < 0 ? 'var(--bad)' : s.on ? 'var(--text-2)' : 'var(--text-3)' }}>
                {s.pts > 0 ? '+' : ''}{s.pts}
              </span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 16, marginBottom: 0, lineHeight: 1.5 }}>
          Quality is 35% of the score — Validation, Impact &amp; Consistency build on top.
        </p>
      </div>
    </div>
  );
}
