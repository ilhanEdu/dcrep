/**
 * Q/V/I/C reputation breakdown: a weighted segmented bar + a card per
 * component. Mirrors the prototype's "Reputation breakdown" block.
 */

import { COMPONENTS } from '../../lib/display';

export interface ComponentScores {
  Q: number;
  V: number;
  I: number;
  C: number;
}

export function ScoreBreakdown({ scores, score }: { scores: ComponentScores; score: number }) {
  // Each component contributes weight% of the bar, filled by its 0–100 value.
  const base = COMPONENTS.reduce((s, c) => s + (scores[c.key] / 100) * c.weight, 0);

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div className="eyebrow">Reputation breakdown</div>
        <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
          Base {base.toFixed(1)} → ×10 = {score}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          height: 16,
          borderRadius: 8,
          overflow: 'hidden',
          background: 'var(--surface-3)',
          marginBottom: 18,
        }}
      >
        {COMPONENTS.map((c) => (
          <div
            key={c.key}
            title={`${c.name}: ${scores[c.key]}/100`}
            style={{
              width: `${(scores[c.key] / 100) * c.weight}%`,
              background: c.colorVar,
            }}
          />
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {COMPONENTS.map((c) => (
          <div
            key={c.key}
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: 15 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
              <span
                className="mono"
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 600,
                  fontSize: 13,
                  background: `color-mix(in oklab, ${c.colorVar} 18%, transparent)`,
                  color: c.colorVar,
                }}
              >
                {c.key}
              </span>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)' }}>×{c.weight}%</span>
            </div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 600, lineHeight: 1 }}>
              {scores[c.key]}
              <span style={{ fontSize: 13, color: 'var(--text-3)' }}>/100</span>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)', marginTop: 5 }}>{c.name}</div>
            <div style={{ height: 4, borderRadius: 999, background: 'var(--surface-3)', overflow: 'hidden', marginTop: 9 }}>
              <div style={{ height: '100%', width: `${scores[c.key]}%`, background: c.colorVar }} />
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 8, lineHeight: 1.35 }}>{c.desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
