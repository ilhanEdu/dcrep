/**
 * Role sync — when a member's tier changes, update their Discord roles from the
 * server's tier→role mapping (tier_configs.discordRoleId). Handles missing
 * permissions / deleted roles gracefully (logs, never throws into the event loop).
 */

import { eq } from 'drizzle-orm';
import type { Guild } from 'discord.js';
import { db, tierConfigs } from '@dcrep/db';
import { DEFAULT_TIERS, type Tier } from '@dcrep/shared';

export async function syncMemberRole(
  guild: Guild,
  discordUserId: string,
  serverId: string,
  newTier: Tier,
): Promise<void> {
  try {
    const configs = await db
      .select({ tierNumber: tierConfigs.tierNumber, roleId: tierConfigs.discordRoleId })
      .from(tierConfigs)
      .where(eq(tierConfigs.serverId, serverId));

    const mappedRoleIds = configs
      .map((c) => c.roleId)
      .filter((id): id is string => Boolean(id));
    if (mappedRoleIds.length === 0) return; // server hasn't mapped tier roles yet

    const targetLevel = DEFAULT_TIERS.find((t) => t.tier === newTier)?.level ?? 0;
    const targetRoleId = configs.find((c) => c.tierNumber === targetLevel)?.roleId ?? null;

    const guildMember = await guild.members.fetch(discordUserId).catch(() => null);
    if (!guildMember) return;

    // Remove other dcRep tier roles, add the target one.
    const toRemove = mappedRoleIds.filter(
      (id) => id !== targetRoleId && guildMember.roles.cache.has(id),
    );
    if (toRemove.length) await guildMember.roles.remove(toRemove).catch(logRoleError);
    if (targetRoleId && !guildMember.roles.cache.has(targetRoleId)) {
      await guildMember.roles.add(targetRoleId).catch(logRoleError);
    }
  } catch (err) {
    logRoleError(err);
  }
}

function logRoleError(err: unknown): void {
  console.warn('[role-sync] could not update roles (check bot Manage Roles + role hierarchy):', err);
}
