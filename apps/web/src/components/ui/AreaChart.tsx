'use client';

import { useId, useMemo, useRef, useState } from 'react';

/**
 * Single-series area chart with a crosshair and tooltip.
 *
 * Single-series on purpose: an HTML chart is interactive by default, and one
 * series means magnitude is carried by position alone — no categorical palette,
 * so nothing here depends on distinguishing hues. The dcRep tier colours fail
 * colour-vision separation (t3/t4 sit 6.8 ΔE apart in normal vision), so a
 * multi-series version would need a validated palette, not these tokens.
 *
 * The gradient id comes from useId. The older Sparkline derived it from the
 * data, which collides when two charts on one page happen to share a shape —
 * the second chart then renders with the first one's fill.
 */

export interface AreaPoint {
  /** X-axis label shown in the tooltip. */
  label: string;
  value: number;
}

interface AreaChartProps {
  points: AreaPoint[];
  height?: number;
  /** Tooltip noun, e.g. "visitors". */
  unit?: string;
  color?: string;
}

const W = 600;
const PAD = 6;

export function AreaChart({ points, height = 120, unit = '', color = 'var(--accent)' }: AreaChartProps) {
  const gradId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const geometry = useMemo(() => {
    if (points.length < 2) return null;
    const max = Math.max(...points.map((p) => p.value), 1);
    const coords = points.map((p, i) => {
      const x = PAD + (i / (points.length - 1)) * (W - PAD * 2);
      const y = PAD + (1 - p.value / max) * (height - PAD * 2);
      return [x, y] as const;
    });
    const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const area = `${line} L${coords[coords.length - 1]![0].toFixed(1)} ${height - PAD} L${coords[0]![0].toFixed(1)} ${height - PAD} Z`;
    return { coords, line, area, max };
  }, [points, height]);

  if (!geometry) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: 'var(--text-3)', fontSize: 13 }}>
        Not enough data yet.
      </div>
    );
  }

  /** Map pointer x to the nearest data index, in the element's own pixel space. */
  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const box = wrap.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const ratio = (e.clientX - box.left) / box.width;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))));
  }

  const active = hover !== null ? points[hover] : null;
  const activeCoord = hover !== null ? geometry.coords[hover] : null;
  // Flip the tooltip to the left of the crosshair near the right edge so it
  // never overflows the panel.
  const hoverRatio = hover !== null ? hover / (points.length - 1) : 0;

  return (
    <div
      ref={wrap}
      style={{ position: 'relative' }}
      onPointerMove={onMove}
      onPointerLeave={() => setHover(null)}
    >
      <svg
        className="chart-svg"
        viewBox={`0 0 ${W} ${height}`}
        height={height}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Trend of ${points.length} points, peak ${geometry.max}${unit ? ` ${unit}` : ''}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={geometry.area} fill={`url(#${gradId})`} />
        <path className="chart-line" d={geometry.line} stroke={color} />
        {activeCoord && (
          <>
            <line
              className="chart-grid"
              x1={activeCoord[0]}
              y1={PAD}
              x2={activeCoord[0]}
              y2={height - PAD}
              stroke="var(--border-strong)"
            />
            {/* 2px surface ring keeps the marker legible over the fill. */}
            <circle cx={activeCoord[0]} cy={activeCoord[1]} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>

      {active && (
        <div
          className="chart-tip"
          style={{
            left: `${hoverRatio * 100}%`,
            transform: hoverRatio > 0.75 ? 'translate(-100%, -100%)' : 'translate(8px, -100%)',
            top: 0,
          }}
        >
          <div style={{ color: 'var(--text-3)', fontSize: 11 }}>{active.label}</div>
          <div style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            {active.value.toLocaleString()} {unit}
          </div>
        </div>
      )}
    </div>
  );
}
