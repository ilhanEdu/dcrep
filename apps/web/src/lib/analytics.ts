/**
 * Server-side helpers for first-party analytics.
 *
 * The design constraint: count visitors usefully without creating anything that
 * identifies one. Nothing is written to the visitor's device and no raw IP is
 * ever persisted — see packages/db/src/schema/analytics.ts for the full model.
 */

import { createHash } from 'node:crypto';

/** Session window. Long enough to span reading a few pages, short enough that
 *  two unrelated visits in a day don't merge into one. */
const SESSION_WINDOW_MS = 30 * 60 * 1000;

/**
 * Salt for the visitor digest. Without a secret, a hash of (ip + user-agent) is
 * trivially reversible by brute-forcing the IP space, so the salt is what makes
 * this pseudonymous rather than merely obfuscated.
 *
 * Falls back to NEXTAUTH_SECRET, which is always present in a working
 * deployment, so analytics can never silently degrade to an unsalted hash.
 */
function salt(): string {
  const s = process.env.ANALYTICS_SALT ?? process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error('ANALYTICS_SALT (or NEXTAUTH_SECRET) must be set to record analytics.');
  return s;
}

const sha256 = (input: string): string => createHash('sha256').update(input).digest('hex');

/**
 * Pseudonymous visitor id, rotating every UTC day.
 *
 * Rotation is the point: within a day the same person is countable, and across
 * days they are not correlatable. It self-expires without depending on anyone
 * remembering to run a purge.
 */
export function visitorHash(ip: string, userAgent: string): string {
  const day = new Date().toISOString().slice(0, 10);
  return sha256(`${ip}|${userAgent}|${day}|${salt()}`);
}

/**
 * Groups a visitor's events into a visit.
 *
 * This is a fixed 30-minute tumbling window rather than a sliding
 * inactivity timeout, which is an approximation: a visit straddling the
 * boundary is counted as two sessions. Tracking true inactivity would mean
 * server-side session state on every request, which is not worth it for a
 * bounce-rate denominator.
 */
export function sessionKey(visitor: string): string {
  const bucket = Math.floor(Date.now() / SESSION_WINDOW_MS);
  return sha256(`${visitor}|${bucket}`);
}

/**
 * Crawlers, previewers, and uptime monitors. Rejected at ingest rather than
 * stored and filtered later — otherwise a link posted to Discord or Slack
 * generates a burst of unfurl requests that reads as real traffic.
 */
const BOT_PATTERN =
  /bot|crawl|spider|slurp|headless|preview|monitor|curl|wget|python-requests|axios|node-fetch|discordbot|slackbot|twitterbot|facebookexternalhit|whatsapp|telegram|lighthouse|pingdom|uptime|semrush|ahrefs/i;

export const isBot = (userAgent: string): boolean => BOT_PATTERN.test(userAgent);

export function deviceClass(userAgent: string): 'mobile' | 'tablet' | 'desktop' {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(userAgent)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(userAgent)) return 'mobile';
  return 'desktop';
}

/**
 * Referring host only. The full referring URL can carry search terms or private
 * path segments from the source site, none of which we have any business
 * storing. Self-referrals collapse to 'direct' so internal navigation doesn't
 * show up as its own top traffic source.
 */
export function referrerHost(referrer: string | null, ownHost: string | null): string | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '');
    if (ownHost && host === ownHost.replace(/^www\./, '')) return null;
    return host.slice(0, 255);
  } catch {
    return null;
  }
}

/**
 * Route patterns whose dynamic segment is a user or guild identifier.
 *
 * Storing `/u/123456789012345678` would put a Discord user id in the analytics
 * table — a durable personal identifier, in the one table built specifically to
 * avoid holding any. Collapsing to the route pattern also makes "top pages"
 * aggregate properly instead of scattering across one row per profile.
 */
const DYNAMIC_ROUTES: [RegExp, string][] = [
  [/^\/u\/[^/]+$/, '/u/[userId]'],
  [/^\/s\/[^/]+\/leaderboard$/, '/s/[serverId]/leaderboard'],
  [/^\/s\/[^/]+$/, '/s/[serverId]'],
  [/^\/setup\/[^/]+$/, '/setup/[serverId]'],
  [/^\/dashboard\/[^/]+$/, '/dashboard/[serverId]'],
  [/^\/dashboard\/[^/]+\/(.+)$/, '/dashboard/[serverId]/$1'],
];

/** Normalize to a pathname with identifiers stripped. Query strings are dropped. */
export function normalizePath(rawPath: string): string {
  let path: string;
  try {
    // Accepts either a bare pathname or a full URL.
    path = rawPath.startsWith('/') ? rawPath : new URL(rawPath).pathname;
  } catch {
    return '/';
  }
  path = path.split('?')[0]!.split('#')[0]!;
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (!path.startsWith('/')) path = `/${path}`;

  for (const [pattern, replacement] of DYNAMIC_ROUTES) {
    if (pattern.test(path)) return path.replace(pattern, replacement).slice(0, 512);
  }
  return path.slice(0, 512);
}

/** Country from the CDN's geo header. CloudFront and Vercel use different names. */
export function geoCountry(headers: Headers): string | null {
  const raw =
    headers.get('cloudfront-viewer-country') ?? headers.get('x-vercel-ip-country') ?? null;
  return raw && /^[A-Za-z]{2}$/.test(raw) ? raw.toUpperCase() : null;
}

const clean = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

export const utmValue = (v: unknown): string | null => clean(v, 128);
