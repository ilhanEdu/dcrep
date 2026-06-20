import { NextResponse } from 'next/server';
import { db, getNotifications, getServerMemberIdsForUser, markNotificationsRead } from '@dcrep/db';
import { getSession } from '@/lib/session';
import { isSameOrigin } from '@/lib/security';

export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ items: [], unread: 0 });
  const ids = await getServerMemberIdsForUser(db, session.user.id);
  const items = await getNotifications(db, ids, 20);
  const unread = items.filter((n) => !n.read).length;
  return NextResponse.json({ items, unread });
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ ok: false }, { status: 401 });
  const ids = await getServerMemberIdsForUser(db, session.user.id);
  await markNotificationsRead(db, ids);
  return NextResponse.json({ ok: true });
}
