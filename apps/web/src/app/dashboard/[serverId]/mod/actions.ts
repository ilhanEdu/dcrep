'use server';

/** Mod server actions (§5.9) — confirm/dismiss anti-gaming flags. */

import { revalidatePath } from 'next/cache';
import { db, resolveFlag } from '@dcrep/db';
import { requireMod } from '@/lib/session';

export async function reviewFlag(
  serverId: string,
  flagId: string,
  status: 'confirmed' | 'dismissed',
): Promise<void> {
  const access = await requireMod(serverId);
  await resolveFlag(db, flagId, status, access.serverMemberId, access.server.id);
  revalidatePath(`/dashboard/${serverId}/mod`);
  revalidatePath(`/dashboard/${serverId}/mod/flags`);
}
