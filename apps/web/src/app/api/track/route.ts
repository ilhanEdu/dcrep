/**
 * First-party analytics ingest.
 *
 * Deliberately unauthenticated — it records anonymous visitors, most of whom
 * have no account. What keeps it from being an open write endpoint is the
 * same-origin check, a per-IP rate limit, bot rejection, and the fact that
 * every stored field is either derived server-side or clamped to an allowlist.
 * A caller cannot influence the visitor hash, the country, or the timestamp.
 */

import { NextResponse } from 'next/server';
import { db, recordWebEvent } from '@dcrep/db';
import { isSameOrigin } from '@/lib/security';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import {
  deviceClass,
  geoCountry,
  isBot,
  normalizePath,
  referrerHost,
  sessionKey,
  utmValue,
  visitorHash,
} from '@/lib/analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KINDS = new Set(['pageview', 'invite_click', 'cta_click']);

/** Analytics is never worth failing a visitor's request over — always 204. */
const ok = () => new NextResponse(null, { status: 204 });

export async function POST(req: Request) {
  // Cross-site POSTs would let anyone inflate someone else's numbers.
  if (!isSameOrigin(req)) return ok();

  const userAgent = req.headers.get('user-agent') ?? '';
  if (!userAgent || isBot(userAgent)) return ok();

  const ip = clientIp(req);

  // Fails OPEN: an Upstash outage should cost us some duplicate pageviews, not
  // a stream of errors on every page load. The opposite tradeoff from the
  // billing routes, and for the opposite reason — nothing here grants anything.
  const limit = await rateLimit(`track:${ip}`, 120, 60_000);
  if (!limit.ok) return ok();

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return ok();
  }

  const kind = typeof body.kind === 'string' ? body.kind : 'pageview';
  if (!KINDS.has(kind)) return ok();

  const visitor = visitorHash(ip, userAgent);

  await recordWebEvent(db, {
    kind,
    visitorHash: visitor,
    sessionKey: sessionKey(visitor),
    path: normalizePath(typeof body.path === 'string' ? body.path : '/'),
    referrerHost: referrerHost(
      typeof body.referrer === 'string' ? body.referrer : null,
      req.headers.get('host'),
    ),
    utmSource: utmValue(body.utmSource),
    utmMedium: utmValue(body.utmMedium),
    utmCampaign: utmValue(body.utmCampaign),
    country: geoCountry(req.headers),
    device: deviceClass(userAgent),
  });

  return ok();
}
