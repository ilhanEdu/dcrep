/**
 * Server-side session + access-control helpers.
 *
 * Authorization combines two sources:
 *  - the Discord guild permissions captured at sign-in (admin / mod), and
 *  - the dcRep server-member row (membership, opt-out, persisted is_mod/admin).
 * A user is treated as admin/mod if EITHER source grants it, so a server owner
 * can manage dcRep before the bot has synced role flags.
 */

import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { db, resolveServerMemberForUser, type ServerSummary } from '@dcrep/db';
import { PERM, authOptions, hasPerm, type SessionGuild } from './auth';
import { cachedGetServer } from './cache';

export async function getSession() {
  return getServerSession(authOptions);
}

export async function requireUser() {
  const session = await getSession();
  if (!session?.user?.id) redirect('/api/auth/signin?callbackUrl=/dashboard');
  return session;
}

function guildPerms(guilds: SessionGuild[], discordGuildId: string): string | null {
  return guilds.find((g) => g.id === discordGuildId)?.permissions ?? null;
}

export interface ServerAccess {
  server: ServerSummary;
  serverMemberId: string | null;
  isMember: boolean;
  isMod: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  discordUserId: string;
}

/**
 * Resolve a user's access to a dcRep server. `null` server → not found.
 * Combines Discord guild permissions with the persisted member flags.
 */
export async function getServerAccess(serverId: string): Promise<ServerAccess | null> {
  const session = await requireUser();
  const discordUserId = session.user.id;
  const server = await cachedGetServer(serverId);
  if (!server) return null;

  const perms = guildPerms(session.guilds, server.discordGuildId);
  const permAdmin = perms ? hasPerm(perms, PERM.ADMINISTRATOR) || hasPerm(perms, PERM.MANAGE_GUILD) : false;
  const permMod = perms
    ? permAdmin || hasPerm(perms, PERM.MANAGE_MESSAGES) || hasPerm(perms, PERM.MODERATE_MEMBERS)
    : false;

  const member = await resolveServerMemberForUser(db, server.id, discordUserId);

  return {
    server,
    serverMemberId: member?.id ?? null,
    isMember: !!member,
    isMod: permMod || !!member?.isMod || !!member?.isAdmin,
    isAdmin: permAdmin || !!member?.isAdmin,
    isOwner: !!perms && permAdmin,
    discordUserId,
  };
}

/** Guard a mod page: redirects if the user can't moderate this server. */
export async function requireMod(serverId: string): Promise<ServerAccess> {
  const access = await getServerAccess(serverId);
  if (!access) redirect('/dashboard');
  if (!access.isMod) redirect(`/dashboard/${serverId}`);
  return access;
}

/** Guard an admin page: redirects if the user isn't an admin of this server. */
export async function requireAdmin(serverId: string): Promise<ServerAccess> {
  const access = await getServerAccess(serverId);
  if (!access) redirect('/dashboard');
  if (!access.isAdmin) redirect(`/dashboard/${serverId}`);
  return access;
}
