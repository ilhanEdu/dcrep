import { NextResponse } from 'next/server';
import type { Plan } from '@dcrep/shared';
import { db, blockServer, unblockServer, upsertSubscription } from '@dcrep/db';
import { isSameOrigin } from '@/lib/security';
import { currentDiscordId, isPlatformAdmin } from '@/lib/platform-admin';

export const runtime = 'nodejs';

const DAY_MS = 24 * 60 * 60 * 1000;
const PLANS: Plan[] = ['free', 'community', 'pro', 'enterprise'];

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const me = await currentDiscordId();
  if (!isPlatformAdmin(me)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = (await req.json()) as {
    action?: 'grant' | 'block' | 'unblock';
    serverId?: string;
    plan?: Plan;
    days?: number;
    reason?: string;
  };
  if (!body.serverId) return NextResponse.json({ error: 'Missing serverId' }, { status: 400 });

  switch (body.action) {
    case 'grant': {
      const plan = body.plan;
      if (!plan || !PLANS.includes(plan))
        return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
      const days = Math.max(0, Math.floor(body.days ?? 30));
      const currentPeriodEnd = plan === 'free' || days === 0 ? null : new Date(Date.now() + days * DAY_MS);
      await upsertSubscription(db, {
        serverId: body.serverId,
        plan,
        status: plan === 'free' ? 'canceled' : 'active',
        currentPeriodEnd,
      });
      return NextResponse.json({ ok: true });
    }
    case 'block':
      await blockServer(db, body.serverId, body.reason?.trim() || null);
      return NextResponse.json({ ok: true });
    case 'unblock':
      await unblockServer(db, body.serverId);
      return NextResponse.json({ ok: true });
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}
