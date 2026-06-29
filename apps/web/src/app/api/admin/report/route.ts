import { NextResponse } from 'next/server';
import { adminAlertConfigured } from '@dcrep/shared';
import { isSameOrigin } from '@/lib/security';
import { currentDiscordId, isPlatformAdmin } from '@/lib/platform-admin';
import { sendPlatformReport } from '@/lib/admin-alert';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const me = await currentDiscordId();
  if (!isPlatformAdmin(me)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  if (!adminAlertConfigured())
    return NextResponse.json(
      { error: 'No alert channel configured. Set ADMIN_ALERT_WEBHOOK_URL in the environment.' },
      { status: 400 },
    );

  const ok = await sendPlatformReport();
  return ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: 'Failed to post the report. Check the webhook URL.' }, { status: 502 });
}
