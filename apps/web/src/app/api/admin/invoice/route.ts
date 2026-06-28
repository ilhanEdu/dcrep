import { NextResponse } from 'next/server';
import { db, deleteCryptoInvoice } from '@dcrep/db';
import { isSameOrigin } from '@/lib/security';
import { currentDiscordId, isPlatformAdmin } from '@/lib/platform-admin';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const me = await currentDiscordId();
  if (!isPlatformAdmin(me)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { action, id } = (await req.json()) as { action?: string; id?: string };
  if (action === 'delete' && id) {
    await deleteCryptoInvoice(db, id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
