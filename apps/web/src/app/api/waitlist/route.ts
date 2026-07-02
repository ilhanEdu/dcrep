/**
 * POST /api/waitlist — public closed-beta signup. Persists the request to the
 * `waitlist` table (shown in /admin) and, if WAITLIST_WEBHOOK_URL is set, also
 * pings a private Discord channel so the operator is notified in real time.
 */

import { NextResponse } from 'next/server';
import { db, createWaitlistEntry } from '@dcrep/db';
import { isSameOrigin, clampText } from '@/lib/security';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { alertWaitlistSignup } from '@/lib/admin-alert';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  // Public unauthenticated endpoint — throttle per IP.
  const limited = await rateLimit(`waitlist:${clientIp(req)}`, 5, 10 * 60_000);
  if (!limited.ok)
    return NextResponse.json({ error: 'Too many requests. Try again in a few minutes.' }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }

  // Honeypot: real users never fill this hidden field; bots do. Pretend success.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return NextResponse.json({ ok: true });
  }

  const discord = clampText(body.discord, 100);
  const server = clampText(body.server, 120);
  const email = clampText(body.email, 160);
  const note = clampText(body.note, 600);

  if (!discord && !email) {
    return NextResponse.json({ error: 'Add your Discord handle or email so we can reach you.' }, { status: 400 });
  }
  if (!server) {
    return NextResponse.json({ error: 'Tell us which community this is for.' }, { status: 400 });
  }

  try {
    await createWaitlistEntry(db, {
      discordHandle: discord || null,
      email: email || null,
      serverName: server,
      note: note || null,
    });
  } catch (err) {
    console.error('[waitlist] failed to persist signup:', err);
    return NextResponse.json({ error: 'Could not save your request. Try again.' }, { status: 500 });
  }

  await alertWaitlistSignup({ serverName: server, discord, email, note });

  return NextResponse.json({ ok: true });
}
