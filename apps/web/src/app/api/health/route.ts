/**
 * Health check (§7.9) — verifies the web app can reach the database. Used by
 * uptime monitors and platform health probes.
 */

import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@dcrep/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({ status: 'ok', db: true, ts: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: 'degraded', db: false, ts: new Date().toISOString() }, { status: 503 });
  }
}
