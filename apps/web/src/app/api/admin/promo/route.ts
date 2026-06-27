import { NextResponse } from 'next/server';
import type { Plan } from '@dcrep/shared';
import { db, createPromoCode, deletePromoCode, setPromoActive } from '@dcrep/db';
import { isSameOrigin } from '@/lib/security';
import { currentDiscordId, isPlatformAdmin } from '@/lib/platform-admin';

export const runtime = 'nodejs';

type Kind = 'percent' | 'fixed' | 'free_days';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const me = await currentDiscordId();
  if (!isPlatformAdmin(me)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = (await req.json()) as {
    action?: 'create' | 'toggle' | 'delete';
    id?: string;
    active?: boolean;
    code?: string;
    kind?: Kind;
    value?: number;
    planRestriction?: Plan | '';
    boundDiscordId?: string;
    maxRedemptions?: number | null;
    perUserLimit?: number;
    startsAt?: string | null;
    expiresAt?: string | null;
  };

  switch (body.action) {
    case 'create': {
      const code = body.code?.trim();
      const kind = body.kind;
      const value = Number(body.value);
      if (!code || !kind || !Number.isFinite(value) || value <= 0)
        return NextResponse.json({ error: 'Code, kind, and a positive value are required.' }, { status: 400 });
      if (kind === 'percent' && (value < 1 || value > 100))
        return NextResponse.json({ error: 'Percent must be 1–100.' }, { status: 400 });
      try {
        const promo = await createPromoCode(db, {
          code,
          kind,
          // fixed value comes in as USD → store cents
          value: kind === 'fixed' ? Math.round(value * 100) : Math.round(value),
          planRestriction: body.planRestriction ? (body.planRestriction as Plan) : null,
          boundDiscordId: body.boundDiscordId?.trim() || null,
          maxRedemptions: body.maxRedemptions != null ? Math.floor(body.maxRedemptions) : null,
          perUserLimit: body.perUserLimit != null ? Math.floor(body.perUserLimit) : 1,
          startsAt: body.startsAt ? new Date(body.startsAt) : null,
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
          createdByDiscordId: me!,
        });
        return NextResponse.json({ ok: true, id: promo.id });
      } catch (e) {
        const msg = (e as Error).message.includes('unique') ? 'That code already exists.' : 'Could not create code.';
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }
    case 'toggle': {
      if (!body.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
      await setPromoActive(db, body.id, Boolean(body.active));
      return NextResponse.json({ ok: true });
    }
    case 'delete': {
      if (!body.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
      await deletePromoCode(db, body.id);
      return NextResponse.json({ ok: true });
    }
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
}
