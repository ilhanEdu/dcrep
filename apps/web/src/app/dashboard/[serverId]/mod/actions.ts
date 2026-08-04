'use server';

/** Mod server actions (§5.9) — confirm/dismiss anti-gaming flags. */

import { revalidatePath } from 'next/cache';
import { db, resolveFlag } from '@dcrep/db';
import { requireMod } from '@/lib/session';

export async function reviewFlag(
  serverId: string,
  flagId: string,
  status: 'confirmed' | 'dismissed',
): Promise<{ error?: string }> {
  const access = await requireMod(serverId);
  // resolveFlag scopes the write to this server, so a flag id from another
  // server simply doesn't match rather than being silently reviewable here.
  const resolved = await resolveFlag(db, flagId, status, access.serverMemberId, access.server.id);
  if (!resolved) return { error: 'That flag no longer exists in this server.' };

  revalidatePath(`/dashboard/${serverId}/mod`);
  revalidatePath(`/dashboard/${serverId}/mod/flags`);
  return {};
}
