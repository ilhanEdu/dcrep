import { NextResponse } from 'next/server';
import type { Plan } from '@dcrep/shared';
import { db, trackFunnelEvent } from '@dcrep/db';
import { getServerAccess, getSession } from '@/lib/session';
import { createCheckoutSession } from '@/lib/stripe';
import { isSameOrigin } from '@/lib/security';
import { rateLimit } from '@/lib/rate-limit';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = await rateLimit(`checkout:${session.user.id}`, 10, 60_000, { onBackendFailure: 'closed' });
  if (!limited.ok) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });

  const { serverId, plan } = (await req.json()) as { serverId?: string; plan?: Plan };
  if (!serverId || !plan || plan === 'free') {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }

  const access = await getServerAccess(serverId);
  if (!access || !access.isAdmin) {
    return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });
  }
  if (plan === 'enterprise') {
    return NextResponse.json({ error: 'Contact sales for Enterprise.' }, { status: 400 });
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin;
  const result = await createCheckoutSession(plan, access.server.id, origin);
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });
  void trackFunnelEvent(db, 'checkout_started', access.server.id, { plan, method: 'stripe' });
  return NextResponse.json({ url: result.url });
}
