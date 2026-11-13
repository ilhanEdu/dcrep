/**
 * Fixed-window rate limiter (D18).
 *
 * Backend selection:
 *  - Upstash Redis REST (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN set)
 *    — correct on serverless, shared across all lambda instances.
 *  - In-memory Map fallback otherwise — fine for local dev / a single
 *    long-lived instance, but effectively per-instance on Vercel, so set the
 *    Upstash vars in production.
 *
 * On Redis errors the limiter fails open (allows the request) — availability
 * over strictness for these endpoints.
 */

interface Window {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  ok: boolean;
  retryAfter: number;
}

const buckets = new Map<string, Window>();

function upstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function redisLimit(
  cfg: { url: string; token: string },
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  // INCR the window counter; set the expiry only when the key is new.
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      ['INCR', `rl:${key}`],
      ['PEXPIRE', `rl:${key}`, String(windowMs), 'NX'],
      ['PTTL', `rl:${key}`],
    ]),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const rows = (await res.json()) as { result: number }[];
  const count = Number(rows[0]?.result ?? 0);
  const ttlMs = Number(rows[2]?.result ?? windowMs);
  if (count > limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil(ttlMs / 1000)) };
  }
  return { ok: true, retryAfter: 0 };
}

function memoryLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const w = buckets.get(key);
  if (!w || now >= w.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  if (w.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((w.resetAt - now) / 1000) };
  }
  w.count += 1;
  return { ok: true, retryAfter: 0 };
}

export interface RateLimitOptions {
  /**
   * What to do when the Redis backend is unreachable.
   *
   * `'open'` (default) favours availability and suits ordinary endpoints.
   * `'closed'` is required wherever exceeding the limit costs real money or
   * grants entitlements — a limiter that silently disappears during an outage
   * is exactly when an attacker wants it gone.
   */
  onBackendFailure?: 'open' | 'closed';
}

export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  options: RateLimitOptions = {},
): Promise<RateLimitResult> {
  const cfg = upstashConfig();
  if (cfg) {
    try {
      return await redisLimit(cfg, key, limit, windowMs);
    } catch (err) {
      const failClosed = options.onBackendFailure === 'closed';
      console.error(
        `[rate-limit] Upstash unavailable — failing ${failClosed ? 'closed' : 'open'}:`,
        err,
      );
      // Fall back to the per-instance limiter rather than abandoning the limit
      // entirely: weaker than Redis across instances, but far better than none.
      sweep();
      const local = memoryLimit(key, limit, windowMs);
      if (!local.ok || failClosed) return local;
      return { ok: true, retryAfter: 0 };
    }
  }
  sweep();
  return memoryLimit(key, limit, windowMs);
}

/**
 * Client IP for keying anonymous endpoints.
 *
 * On Fly the proxy sets `fly-client-ip` itself, so it cannot be forged. It
 * *appends* to `x-forwarded-for` instead of replacing it, which makes that
 * header's first entry whatever the caller chose to send: keying on it would
 * let anyone reset their own rate limit with a made-up header. The forwarded
 * headers remain as the fallback for hosts that overwrite them (Vercel).
 */
export function clientIp(req: Request): string {
  const fly = req.headers.get('fly-client-ip');
  if (fly) return fly.trim();
  const fwd = req.headers.get('x-forwarded-for');
  return fwd?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
}

// Opportunistic cleanup so the fallback map doesn't grow unbounded.
let lastSweep = 0;
export function sweep(): void {
  const now = Date.now();
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, w] of buckets) if (now >= w.resetAt) buckets.delete(k);
}
