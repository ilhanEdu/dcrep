/**
 * Platform-admin gate. Discord user ids listed in PLATFORM_ADMIN_DISCORD_IDS
 * (comma-separated) get access to the /admin control panel and its APIs —
 * distinct from per-server Discord admins.
 */

import { getServerSession } from 'next-auth';
import { authOptions } from './auth';

export function platformAdminIds(): string[] {
  return (process.env.PLATFORM_ADMIN_DISCORD_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isPlatformAdmin(discordId?: string | null): boolean {
  if (!discordId) return false;
  return platformAdminIds().includes(discordId);
}

/** Resolve the current session's Discord id, or null. */
export async function currentDiscordId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

/** Throwable guard for server components / route handlers. */
export async function requirePlatformAdmin(): Promise<string> {
  const id = await currentDiscordId();
  if (!isPlatformAdmin(id)) throw new Error('FORBIDDEN');
  return id!;
}
