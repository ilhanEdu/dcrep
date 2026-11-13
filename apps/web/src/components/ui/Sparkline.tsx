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

/** Small deterministic string hash (djb2), for stable unique element ids. */
function hash(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i += 1) h = ((h << 5) + h + input.charCodeAt(i)) >>> 0;
  return h.toString(36);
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
  // The id was previously derived from the first point and the series length,
  // so two sparklines on one page with the same shape produced the same id —
  // and SVG resolves url(#id) to the first match, meaning the second chart
  // silently rendered with the first one's gradient. Hash the whole series and
  // the colour instead. Kept deterministic so this stays server-renderable
  // (useId is a hook and would force a client component).
  const gradId = `spark-${hash(`${color}|${values.join(',')}`)}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      {/* preserveAspectRatio="none" stretches the 600-unit viewBox to the
          container width, which also scales the stroke horizontally and makes
          it visibly thicker on verticals than horizontals. non-scaling-stroke
          keeps the weight uniform. */}
      <path className="chart-line" d={line} stroke={color} strokeWidth="2.5" />
    </svg>
  );
}
