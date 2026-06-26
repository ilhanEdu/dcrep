'use client';

import { useEffect, useRef, useState } from 'react';

const COMPONENTS = [
  { key: 'Q', label: 'Quality', value: 78, color: 'var(--accent-2)' },
  { key: 'V', label: 'Validation', value: 64, color: 'var(--t6)' },
  { key: 'I', label: 'Impact', value: 55, color: 'var(--t3)' },
  { key: 'C', label: 'Consistency', value: 71, color: 'var(--t5)' },
];

/** Animated, tilt-on-hover profile card — the hero centerpiece. */
export function HeroCard() {
  const ref = useRef<HTMLDivElement>(null);
  const [filled, setFilled] = useState(false);
  const [score, setScore] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = 432;
    if (reduce) {
      setFilled(true);
      setScore(target);
      return;
    }
    const t = setTimeout(() => setFilled(true), 250);
    const start = performance.now();
    const dur = 1500;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      setScore(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    };
    const raf = setTimeout(() => requestAnimationFrame(tick), 250);
    return () => {
      clearTimeout(t);
      clearTimeout(raf);
    };
  }, []);

  function onMove(e: React.MouseEvent) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1000px) rotateY(${px * 8}deg) rotateX(${-py * 8}deg)`;
  }
  function onLeave() {
    if (ref.current) ref.current.style.transform = 'perspective(1000px) rotateY(0) rotateX(0)';
  }

  return (
    <div className="hero-card-float" onMouseMove={onMove} onMouseLeave={onLeave} style={{ position: 'relative', zIndex: 1 }}>
      <div ref={ref} className="hero-card glass-card" style={{ width: 360, maxWidth: '100%', padding: 24 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
          <span
            className="display"
            style={{
              width: 52,
              height: 52,
              borderRadius: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 18,
              flex: 'none',
              background: 'linear-gradient(135deg, #6a59d6, #c98fe0)',
              color: '#fff',
            }}
          >
            AK
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="display" style={{ fontWeight: 700, fontSize: 17 }}>akira.dev</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>in Crypto Alchemy</div>
          </div>
          <span className="chip" style={{ background: 'color-mix(in oklab, var(--t4) 16%, transparent)', color: 'var(--t4)', fontSize: 12 }}>
            <span className="dot" /> Trusted
          </span>
        </div>

        {/* Score */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
          <span className="mono gradient-text" style={{ fontSize: 52, fontWeight: 700, lineHeight: 1 }}>{score}</span>
          <span className="mono" style={{ fontSize: 15, color: 'var(--text-3)' }}>/1000</span>
          <span style={{ marginLeft: 'auto', fontSize: 12.5, color: 'var(--text-3)' }}>Rank <b style={{ color: 'var(--text)' }}>#3</b></span>
        </div>
        <div className="spectrum-line" style={{ margin: '14px 0 20px', opacity: 0.85 }} />

        {/* Component bars */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          {COMPONENTS.map((c) => (
            <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span
                className="mono"
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 7,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 600,
                  fontSize: 11,
                  flex: 'none',
                  background: `color-mix(in oklab, ${c.color} 18%, transparent)`,
                  color: c.color,
                }}
              >
                {c.key}
              </span>
              <span style={{ fontSize: 12.5, color: 'var(--text-2)', width: 78, flex: 'none' }}>{c.label}</span>
              <span className="qbar" style={{ flex: 1 }}>
                <span style={{ width: filled ? `${c.value}%` : 0, background: c.color }} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
