import { NextResponse } from 'next/server';
import { db, setWaitlistStatus, deleteWaitlistEntry, type WaitlistStatus } from '@dcrep/db';
import { isSameOrigin } from '@/lib/security';
import { currentDiscordId, isPlatformAdmin } from '@/lib/platform-admin';

export const runtime = 'nodejs';

const STATUSES: WaitlistStatus[] = ['pending', 'contacted', 'approved', 'declined'];

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const me = await currentDiscordId();
  if (!isPlatformAdmin(me)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = (await req.json()) as { action?: 'status' | 'delete'; id?: string; status?: WaitlistStatus };
  if (!body.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  switch (body.action) {
    case 'status':
      if (!body.status || !STATUSES.includes(body.status))
        return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
      await setWaitlistStatus(db, body.id, body.status);
      return NextResponse.json({ ok: true });
    case 'delete':
      await deleteWaitlistEntry(db, body.id);
      return NextResponse.json({ ok: true });
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}
