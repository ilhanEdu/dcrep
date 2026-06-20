/**
 * Small security helpers (C16).
 *
 * Server Actions already get Next.js's built-in origin protection; these guard
 * the mutating *route handlers* (which don't) against cross-site POSTs, and
 * provide input clamping used at action boundaries.
 */

/** True if the request originates from our own site (CSRF defense for routes). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin) return true; // non-browser / same-origin server fetches omit Origin
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Trim + hard-cap a free-text field. */
export function clampText(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Coerce + clamp an integer into [min, max]. */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
