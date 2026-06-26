'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';

interface Sample {
  id: string;
  label: string;
  user: string;
  avatar: string;
  text: string;
}

const SAMPLES: Sample[] = [
  { id: 'low', label: 'Low-effort', user: '0xdegen', avatar: '/demo-degen.png', text: 'gm 🚀 wen moon' },
  {
    id: 'question',
    label: 'A question',
    user: 'jaywhale',
    avatar: '/demo-whale.png',
    text: 'why is my balance showing 0 after bridging to Base?',
  },
  {
    id: 'alpha',
    label: 'Shared alpha',
    user: 'satoshilite',
    avatar: '/demo-satoshi.png',
    text: 'Clear breakdown of how L2 fees actually work — gas vs blob costs, and why Base settles cheaper than mainnet: https://example.com/l2-fees',
  },
  {
    id: 'answer',
    label: 'A real answer',
    user: 'mev.eth',
    avatar: '/demo-mev.png',
    text:
      "Your funds aren't lost — you bridged to Base but your wallet is still on Ethereum. Fix it:\n```\nNetwork: Base\nChain ID: 8453\nRPC: https://mainnet.base.org\n```\n1. Add the Base network\n2. Switch to it\n3. Your balance shows up\n\nAlways double-check the destination chain before bridging.",
  },
];

/** Analyze a message the way dcRep's Quality component does. */
function analyze(text: string) {
  const len = text.trim().length;
  const hasCode = /```|`[^`]+`/.test(text);
  const hasLink = /https?:\/\//.test(text);
  const hasSteps = /(^|\n)\s*(\d+\.|[-*•])\s/.test(text);
  const lowEffort = len < 16 && !hasCode && !hasLink;

  const lenPts = Math.min(40, Math.round((len / 90) * 40));
  const signals = [
    { label: `${len} characters`, on: len >= 80, pts: lenPts },
    { label: 'Code / config block', on: hasCode, pts: hasCode ? 28 : 0 },
    { label: 'Link to a source', on: hasLink, pts: hasLink ? 16 : 0 },
    { label: 'Steps / structure', on: hasSteps, pts: hasSteps ? 16 : 0 },
  ];
  if (lowEffort) signals.push({ label: 'Low-effort pattern', on: true, pts: -20 });

  const q = Math.max(0, Math.min(100, signals.reduce((s, x) => s + x.pts, 0)));
  return { signals, q };
}

/** Render a message with fenced code blocks shown as styled boxes. */
function renderMessage(text: string): ReactNode {
  const parts = text.split(/```(?:\w+)?\n?([\s\S]*?)```/g);
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <pre key={i} className="demo-code">{p.replace(/\n$/, '')}</pre>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

export function ScoreDemo() {
  const [active, setActive] = useState('answer');
  const [fill, setFill] = useState(0);
  const sample = SAMPLES.find((s) => s.id === active)!;
  const { signals, q } = analyze(sample.text);

  useEffect(() => {
    setFill(0);
    const t = setTimeout(() => setFill(q), 80);
    return () => clearTimeout(t);
  }, [active, q]);

  const tone = q >= 70 ? 'var(--good)' : q >= 35 ? 'var(--accent-2)' : 'var(--text-3)';

  return (
    <div className="glass-card demo-grid" style={{ padding: 0, overflow: 'hidden' }}>
      {/* Left: the channel + message */}
      <div style={{ padding: 22, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 18 }}>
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

        <div style={{ fontSize: 11.5, color: 'var(--text-3)', fontWeight: 600, marginBottom: 12 }}># general · Crypto Alchemy</div>

        <div style={{ display: 'flex', gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sample.avatar} alt={sample.user} width={40} height={40} style={{ width: 40, height: 40, borderRadius: '50%', flex: 'none', display: 'block' }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 5 }}>
              {sample.user} <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: 11.5 }}>today</span>
            </div>
            <div style={{ fontSize: 14, color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.6, wordBreak: 'break-word' }}>
              {renderMessage(sample.text)}
            </div>
          </div>
        </div>
      </div>

      {/* Right: dcRep's read */}
      <div style={{ padding: 22, background: 'color-mix(in oklab, var(--surface-2) 55%, transparent)' }}>
        <div className="eyebrow" style={{ marginBottom: 14 }}>dcRep reads it as</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
          <span className="mono" style={{ fontSize: 42, fontWeight: 700, lineHeight: 1, color: tone, transition: 'color 0.4s ease' }}>{Math.round(fill)}</span>
          <span className="mono" style={{ fontSize: 13, color: 'var(--text-3)' }}>/100 Quality</span>
        </div>
        <span className="qbar" style={{ display: 'block', height: 8, marginBottom: 20 }}>
          <span style={{ width: `${fill}%`, background: 'linear-gradient(90deg, var(--accent), var(--accent-2))' }} />
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {signals.map((s) => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  flex: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  background: s.on ? (s.pts < 0 ? 'color-mix(in oklab, var(--bad) 22%, transparent)' : 'color-mix(in oklab, var(--good) 22%, transparent)') : 'var(--surface-3)',
                  color: s.on ? (s.pts < 0 ? 'var(--bad)' : 'var(--good)') : 'var(--text-3)',
                }}
              >
                {s.on ? (s.pts < 0 ? '✕' : '✓') : '·'}
              </span>
              <span style={{ flex: 1, color: s.on ? 'var(--text-2)' : 'var(--text-3)' }}>{s.label}</span>
              <span className="mono" style={{ color: s.pts < 0 ? 'var(--bad)' : s.on ? 'var(--text)' : 'var(--text-3)', fontWeight: 600 }}>
                {s.pts > 0 ? '+' : ''}{s.pts}
              </span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 18, marginBottom: 0, lineHeight: 1.55 }}>
          Quality is 35% of the score — Validation, Impact &amp; Consistency build on top.
        </p>
      </div>
    </div>
  );
}
