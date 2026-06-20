/**
 * Inline-SVG line chart for a 30-day score series. Pure/server-rendered — no
 * client JS. Renders an area fill + stroke, scaled to the value range.
 */

interface SparklineProps {
  values: number[];
  height?: number;
  color?: string;
  /** Fixed domain; defaults to min/max of the data with a little padding. */
  min?: number;
  max?: number;
}

export function Sparkline({ values, height = 170, color = 'var(--accent)', min, max }: SparklineProps) {
  if (values.length < 2) {
    return (
      <div
        style={{ height, display: 'grid', placeItems: 'center', color: 'var(--text-3)', fontSize: 13 }}
      >
        Not enough history yet.
      </div>
    );
  }

  const W = 600;
  const H = height;
  const pad = 6;
  const lo = min ?? Math.min(...values);
  const hi = max ?? Math.max(...values);
  const span = hi - lo || 1;

  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (W - pad * 2);
    const y = pad + (1 - (v - lo) / span) * (H - pad * 2);
    return [x, y] as const;
  });

  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1]![0].toFixed(1)} ${H - pad} L${pts[0]![0].toFixed(1)} ${H - pad} Z`;
  const gradId = `spark-${Math.round(pts[0]![1])}-${values.length}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
