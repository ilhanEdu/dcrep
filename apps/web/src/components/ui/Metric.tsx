'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Metric tile — a headline number with an optional period-over-period delta.
 *
 * A bare count is rarely actionable ("48 visitors"); the direction is ("48, up
 * from 31"). The delta always renders an arrow glyph alongside its colour, so
 * it survives colour-blindness, greyscale printing, and forced-colors mode.
 */

export interface MetricProps {
  label: string;
  value: number;
  /** Same measure over the preceding period; omit when there's no baseline. */
  previous?: number;
  /** Renders the value (percentages, currency). Defaults to a plain integer. */
  format?: (n: number) => string;
  /** For measures where an increase is bad, e.g. bounce rate. */
  invertDelta?: boolean;
  /** Small caption under the value, shown when there's no delta to display. */
  caption?: string;
  accent?: boolean;
  /** Stagger index — drives the entrance delay set in CSS. */
  index?: number;
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * Counts from 0 to `target` on mount.
 *
 * Uses an ease-out curve so the number decelerates into its final value rather
 * than stopping dead. Skipped entirely under reduced-motion, and for values
 * small enough that animating them is noise rather than polish.
 */
function useCountUp(target: number, durationMs = 750): number {
  const [display, setDisplay] = useState(target);
  const frame = useRef<number>();

  useEffect(() => {
    if (prefersReducedMotion() || target <= 1) {
      setDisplay(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1);
      // easeOutCubic
      const eased = 1 - (1 - t) ** 3;
      setDisplay(target * eased);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [target, durationMs]);

  return display;
}

/** Percent change, or null when there is no baseline to compare against. */
function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / previous;
}

export function Delta({ current, previous, invert = false }: { current: number; previous: number; invert?: boolean }) {
  const change = pctChange(current, previous);

  if (change === null) return <span className="delta delta-flat">new</span>;
  if (Math.abs(change) < 0.005) return <span className="delta delta-flat">no change</span>;

  const up = change > 0;
  const good = invert ? !up : up;
  return (
    <span className={`delta ${good ? 'delta-up' : 'delta-down'}`}>
      <span aria-hidden>{up ? '▲' : '▼'}</span>
      {Math.abs(Math.round(change * 100))}%
      <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>vs prev</span>
    </span>
  );
}

export function Metric({
  label,
  value,
  previous,
  format = (n) => Math.round(n).toLocaleString(),
  invertDelta,
  caption,
  accent,
  index = 0,
}: MetricProps) {
  const animated = useCountUp(value);

  return (
    <div
      className={`metric${accent ? ' metric-accent' : ''}`}
      style={{ '--i': index } as React.CSSProperties}
    >
      <div className="metric-label">{label}</div>
      <div className="metric-value">{format(animated)}</div>
      <div className="metric-foot">
        {previous !== undefined ? (
          <Delta current={value} previous={previous} invert={invertDelta} />
        ) : (
          caption && <span>{caption}</span>
        )}
      </div>
    </div>
  );
}
