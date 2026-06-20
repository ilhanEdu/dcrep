'use server';

/**
 * Settings server actions (§5.7). Each re-validates the session and the
 * caller's membership before mutating — client input is never trusted.
 */

import { revalidatePath } from 'next/cache';
import {
  db,
  setPrivacy,
  setVacation,
  setNotificationPrefs,
  setDeletionRequested,
  resolveServerMemberForUser,
} from '@dcrep/db';
import { requireUser } from '@/lib/session';

async function ownMember(serverId: string) {
  const session = await requireUser();
  const member = await resolveServerMemberForUser(db, serverId, session.user.id);
  return { session, member };
}

export async function togglePrivacy(serverId: string, optedOut: boolean): Promise<void> {
  const { member } = await ownMember(serverId);
  if (!member) return;
  await setPrivacy(db, member.id, optedOut);
  revalidatePath('/dashboard/settings');
  revalidatePath(`/dashboard/${serverId}`);
}

export async function toggleVacation(serverId: string, vacation: boolean): Promise<void> {
  const { member } = await ownMember(serverId);
  if (!member) return;
  await setVacation(db, member.id, vacation);
  revalidatePath('/dashboard/settings');
  revalidatePath(`/dashboard/${serverId}`);
}

export async function saveNotifPrefs(prefs: Record<string, boolean>): Promise<void> {
  const session = await requireUser();
  await setNotificationPrefs(db, session.user.id, prefs);
  revalidatePath('/dashboard/settings');
}

export async function requestDeletion(): Promise<void> {
  const session = await requireUser();
  // Record the deletion request on the global member row; the cleanup worker
  // (§6.9 / §7.4) performs the actual 30-day purge.
  await setDeletionRequested(db, session.user.id);
  revalidatePath('/dashboard/settings');
}
