/**
 * Events: guildMemberAdd / guildMemberUpdate / guildMemberRemove (§4.7, B11).
 *
 * Add    — ensure a server_member row exists so tracking starts immediately.
 * Update — re-sync is_mod / is_admin when the member's permissions change.
 * Remove — deliberately records nothing (see below).
 */

import { PermissionFlagsBits, type GuildMember, type PartialGuildMember } from 'discord.js';
import { db, resolveContext, setMemberRoleFlags } from '@dcrep/db';
import { guildInput, memberUserInput } from '../lib/discord-map.js';

/** Compute + persist a member's mod/admin flags from their Discord permissions. */
async function syncRoleFlags(member: GuildMember, serverMemberId: string): Promise<void> {
  const perms = member.permissions;
  const isAdmin = perms.has(PermissionFlagsBits.Administrator) || perms.has(PermissionFlagsBits.ManageGuild);
  const isMod = isAdmin || perms.has(PermissionFlagsBits.ManageMessages) || perms.has(PermissionFlagsBits.ModerateMembers);
  await setMemberRoleFlags(db, serverMemberId, { isMod, isAdmin });
}

export async function onGuildMemberAdd(member: GuildMember): Promise<void> {
  if (member.user.bot) return;
  const { serverMember } = await resolveContext(db, guildInput(member.guild), memberUserInput(member));
  await syncRoleFlags(member, serverMember.id).catch(() => {});
}

export async function onGuildMemberUpdate(
  old: GuildMember | PartialGuildMember,
  member: GuildMember,
): Promise<void> {
  if (member.user.bot) return;
  // This event fires for every nickname edit, avatar change, boost, timeout and
  // role tweak in the guild — on a busy server, constantly. The only thing this
  // handler persists is the mod/admin flag pair, so when the permission bits
  // are unchanged there is nothing to write and no reason to spend three
  // queries resolving the member.
  if (!old.partial && old.permissions.bitfield === member.permissions.bitfield) return;
  const { serverMember } = await resolveContext(db, guildInput(member.guild), memberUserInput(member));
  await syncRoleFlags(member, serverMember.id).catch(() => {});
}

/**
 * A member left (or was kicked).
 *
 * This used to set `lastActive = now()`, which is the opposite of what leaving
 * means: `lastActive` is the input to inactivity decay, so stamping it on the
 * way out marked departed members as maximally active and protected their score
 * from decaying for the full grace period — leaving them parked on the
 * leaderboard of a server they are no longer in.
 *
 * Leaving is not an activity signal, so the correct action is to record none.
 * The row is deliberately kept: members rejoin, and their history should
 * survive that. Decay now ages their score naturally from their real last
 * message, and retention/anonymization is enforced by the cleanup worker (§7.4).
 */
export async function onGuildMemberRemove(
  member: GuildMember | PartialGuildMember,
): Promise<void> {
  if (member.user?.bot) return;
  // Intentionally a no-op on scoring state — see above.
  if (process.env.NODE_ENV !== 'production') {
    console.debug(`[member] ${member.id} left ${member.guild.id} — score left to decay naturally`);
  }
}
