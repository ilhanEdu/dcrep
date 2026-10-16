/**
 * Brand tokens, mirrored from apps/web/src/app/globals.css `:root`.
 *
 * Deliberately a copy rather than an import: Remotion renders in its own bundle
 * with no access to the web app's CSS custom properties, and a video that
 * silently drifts from the site's palette looks worse than one that never
 * matched. If globals.css changes, change these — the render is a build step, so
 * drift shows up the next time someone renders, not in production.
 */

export const C = {
  bg: '#0c0d11',
  surface: '#15171e',
  surface2: '#1b1e27',
  surface3: '#232734',
  border: 'rgba(255,255,255,0.07)',
  borderStrong: 'rgba(255,255,255,0.13)',

  text: '#e8eaf0',
  text2: '#a6abbd',
  text3: '#888fa1',

  accent: '#5865f2',
  accent2: '#828bff',
  accentSoft: 'rgba(88,101,242,0.16)',
  good: '#54b178',
  warn: '#d8a44e',
  bad: '#e0655f',
} as const;

/** Tier palette, Observer → Legend (--t1 … --t7). */
export const TIERS = [
  { name: 'Observer', color: '#8a93a8', min: 0 },
  { name: 'Contributor', color: '#6f8fd8', min: 100 },
  { name: 'Regular', color: '#3fb4a3', min: 250 },
  { name: 'Trusted', color: '#57b06f', min: 400 },
  { name: 'Veteran', color: '#d8a44e', min: 550 },
  { name: 'Expert', color: '#9b7fe0', min: 720 },
  { name: 'Legend', color: '#e088a0', min: 870 },
] as const;

export interface Tier {
  name: string;
  color: string;
  min: number;
}

export function tierFor(score: number): Tier {
  // Widened to Tier: `as const` would otherwise pin the accumulator to the
  // literal type of TIERS[0] and reject every later assignment.
  let current: Tier = TIERS[0];
  for (const t of TIERS) if (score >= t.min) current = t;
  return current;
}

export const RADIUS = { lg: 18, md: 13, sm: 8 } as const;

/**
 * Space Grotesk / JetBrains Mono are loaded by the web app via next/font. The
 * renderer has no network guarantee, so compositions fall back through the
 * system stack rather than risking a blank frame on a missing webfont.
 */
export const FONT = {
  display: '"Space Grotesk", "Hanken Grotesk", system-ui, -apple-system, sans-serif',
  sans: '"Hanken Grotesk", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;
