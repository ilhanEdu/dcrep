'use client';

import { useEffect, useRef, useState } from 'react';

interface Row {
  user: string;
  avatar: string;
  tier: string;
  color: string;
  score: number;
}

const ROWS: Row[] = [
  { user: 'satoshi.eth', avatar: '/demo-satoshi.png', tier: 'Legend', color: '#e0c64a', score: 911 },
  { user: 'jaywhale', avatar: '/demo-whale.png', tier: 'Veteran', color: '#a06bd4', score: 612 },
  { user: '0xmaxi', avatar: '/demo-degen.png', tier: 'Trusted', color: '#2bb3c0', score: 431 },
  { user: 'mev.eth', avatar: '/demo-mev.png', tier: 'Regular', color: '#3aa675', score: 278 },
  { user: 'akira', avatar: '/demo-avatar.png', tier: 'Contributor', color: '#5b8def', score: 156 },
];

/** Animated score that counts up once on mount. */
function Score({ value, color }: { value: number; color: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(value);
      return;
    }
    const start = performance.now();
    const dur = 1500;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="mono" style={{ fontWeight: 700, fontSize: 16, color, fontVariantNumeric: 'tabular-nums' }}>{n}</span>;
}

export function LeaderboardHero() {
  const ref = useRef<HTMLDivElement>(null);

  // Subtle pointer-follow tilt on the whole board.
  function onMove(e: React.MouseEvent) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    el.style.transform = `perspective(1200px) rotateX(${-((e.clientY - r.top) / r.height - 0.5) * 4}deg) rotateY(${px * 5}deg)`;
  }
  function onLeave() {
    if (ref.current) ref.current.style.transform = 'perspective(1200px) rotateX(0) rotateY(0)';
  }

  return (
    <div onMouseMove={onMove} onMouseLeave={onLeave} style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 520, textAlign: 'left' }}>
      <div ref={ref} className="glass-card lb-hero" style={{ padding: 18, transition: 'transform 0.25s cubic-bezier(0.22,1,0.36,1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 8px 14px' }}>
          <span className="eyebrow" style={{ fontSize: 11 }}>Top reputation</span>
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>· Crypto Alchemy</span>
          <span
            title="An illustrative example — not a live server"
            style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-3)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}
          >
            Sample
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {ROWS.map((r, i) => {
            const top = i === 0;
            return (
              <div
                key={r.user}
                className="lb-row"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '11px 12px',
                  borderRadius: 12,
                  animationDelay: `${i * 110 + 150}ms`,
                  background: top ? `linear-gradient(90deg, color-mix(in oklab, ${r.color} 16%, transparent), transparent 70%)` : 'transparent',
                  boxShadow: top ? `inset 0 0 0 1px color-mix(in oklab, ${r.color} 35%, transparent)` : 'none',
                }}
              >
                <span className="mono" style={{ width: 18, textAlign: 'center', fontWeight: 700, fontSize: 13, color: top ? r.color : 'var(--text-3)', flex: 'none' }}>
                  {i + 1}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={r.avatar}
                  alt={r.user}
                  width={top ? 40 : 34}
                  height={top ? 40 : 34}
                  style={{ width: top ? 40 : 34, height: top ? 40 : 34, borderRadius: '50%', flex: 'none', display: 'block', boxShadow: top ? `0 0 0 2px color-mix(in oklab, ${r.color} 60%, transparent)` : 'none' }}
                />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontWeight: 700, fontSize: 14.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.user}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, color: r.color }}>
                    <span className="dot" style={{ width: 5, height: 5 }} /> {r.tier}
                  </span>
                </div>
                <Score value={r.score} color={top ? r.color : 'var(--text)'} />
                {top && <span style={{ fontSize: 14, marginLeft: 2 }}>👑</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
