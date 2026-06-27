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

/**
 * A simplified preview of dcRep's Quality component, using the same constants
 * as the live engine (substance base, +18 code, +6/link, +12 steps, length
 * curve). The demo message sits in a help channel, so a strong answer earns
 * full credit — exactly as the real engine's channel weighting intends.
 */
function analyze(text: string) {
  const trimmed = text.trim();
  const len = trimmed.length;

  // Empty (e.g. the custom box before anyone types) — neutral, not low-effort.
  if (len === 0) {
    return {
      signals: [
        { label: 'Length & substance', on: false, pts: 0 },
        { label: 'Code / config block', on: false, pts: 0 },
        { label: 'Link to a source', on: false, pts: 0 },
        { label: 'Steps / structure', on: false, pts: 0 },
      ],
      q: 0,
    };
  }

  const hasCode = /```|`[^`]+`/.test(text);
  const linkCount = (text.match(/https?:\/\//g) ?? []).length;
  const hasSteps = /(^|\n)\s*\d+\.\s/.test(text);
  const hasList = /(^|\n)\s*[-*•]\s/.test(text);
  const substantive = len >= 80; // QUALITY.substanceThreshold

  // Bare low-effort utterances ("gm", "wen moon") are damped to a floor.
  const lowEffort = !hasCode && linkCount === 0 && len < 16;
  if (lowEffort) {
    return {
      signals: [
        { label: `${len} characters`, on: false, pts: 0 },
        { label: 'Low-effort pattern — damped', on: true, pts: 8 },
      ],
      q: 8, // QUALITY.baseLowEffort
    };
  }

  // Substance base + length curve (full credit by 600 chars, max +12).
  const base = substantive ? 45 : 14; // baseSubstance / baseLowEffort+6
  const lenBonus = Math.round(Math.min(len / 600, 1) * 12);
  const signals = [
    { label: `${len} characters`, on: substantive, pts: base + lenBonus },
    { label: 'Code / config block', on: hasCode, pts: hasCode ? 18 : 0 },
    { label: 'Link to a source', on: linkCount > 0, pts: Math.min(linkCount, 3) * 6 },
    { label: 'Steps / structure', on: hasSteps || hasList, pts: hasSteps ? 12 : hasList ? 8 : 0 },
  ];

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

const CUSTOM_ID = 'custom';
const MAX_CUSTOM = 600;

export function ScoreDemo() {
  const [active, setActive] = useState('answer');
  const [custom, setCustom] = useState('');
  const [fill, setFill] = useState(0);
  const isCustom = active === CUSTOM_ID;
  const sample = SAMPLES.find((s) => s.id === active);
  const text = isCustom ? custom : (sample?.text ?? '');
  const { signals, q } = analyze(text);

  // Animate from 0 when switching tabs (gives each sample a "reading" beat).
  useEffect(() => {
    setFill(0);
    const t = setTimeout(() => setFill(q), 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // While typing in the custom box, track the score live (CSS smooths the bar).
  useEffect(() => {
    if (isCustom) setFill(q);
  }, [q, isCustom]);

  const tone = q >= 70 ? 'var(--good)' : q >= 35 ? 'var(--accent-2)' : 'var(--text-3)';

  return (
    <div className="glass-card demo-grid" style={{ padding: 0, overflow: 'hidden' }}>
      {/* Left: the channel + message */}
      <div style={{ padding: 22, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 18 }}>
          {[...SAMPLES, { id: CUSTOM_ID, label: '✍️ Your message' }].map((s) => {
            const on = s.id === active;
            return (
              <button
                key={s.id}
                onClick={() => setActive(s.id)}
                className="chip"
                style={
                  on
                    ? { background: 'var(--accent-soft)', color: 'var(--accent-2)', border: '1px solid transparent', cursor: 'pointer' }
                    : { background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border)', fontWeight: 600, cursor: 'pointer' }
                }
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--text-3)', fontWeight: 600, marginBottom: 12 }}># help · Crypto Alchemy</div>

        <div style={{ display: 'flex', gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={isCustom ? '/demo-avatar.png' : sample!.avatar} alt="" width={40} height={40} style={{ width: 40, height: 40, borderRadius: '50%', flex: 'none', display: 'block' }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 5 }}>
              {isCustom ? 'you' : sample!.user} <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: 11.5 }}>today</span>
            </div>
            {isCustom ? (
              <>
                <textarea
                  value={custom}
                  onChange={(e) => setCustom(e.target.value.slice(0, MAX_CUSTOM))}
                  rows={5}
                  placeholder="Type a message — drop in a code block, a link, or numbered steps and watch the score react."
                  aria-label="Type a message to score"
                  style={{
                    width: '100%', resize: 'vertical', minHeight: 96,
                    background: 'var(--surface-2)', color: 'var(--text)',
                    border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px',
                    fontSize: 14, lineHeight: 1.6, fontFamily: 'inherit', outline: 'none',
                  }}
                />
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 6, textAlign: 'right' }}>
                  {custom.trim().length}/{MAX_CUSTOM}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 14, color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.6, wordBreak: 'break-word' }}>
                {renderMessage(sample!.text)}
              </div>
            )}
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
          A simplified preview of Quality (35% of the score). The live engine also weighs the
          channel it&apos;s posted in, plus Validation, Impact &amp; Consistency.
        </p>
      </div>
    </div>
  );
}
