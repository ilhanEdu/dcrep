/**
 * Score service — orchestrates recomputation and its side effects.
 *
 * Events call `queueRecompute(serverMemberId)`. The queue coalesces and then
 * runs `recomputeMemberScore`; on a tier change it syncs Discord roles and DMs
 * the member. Keeping this behind a queue means a burst of activity produces a
 * single recompute + at most one role update.
 */

import { eq } from 'drizzle-orm';
import type { Client } from 'discord.js';
import { db, members, recomputeMemberScore, servers, serverMembers } from '@dcrep/db';
import { TIER_BY_NAME } from '@dcrep/shared';
import { createInMemoryScoreQueue, type ScoreQueue } from '../queue/score-queue.js';
import { syncMemberRole } from '../utils/role-sync.js';
import { notify } from '../utils/dm-notifier.js';

let client: Client | null = null;
let queue: ScoreQueue | null = null;

export function initScoreService(c: Client): void {
  client = c;
  queue = createInMemoryScoreQueue(handleRecompute, {
    debounceMs: 1500,
    onError: (err, id) => console.error(`[score] recompute failed for ${id}:`, err),
  });
}

export function queueRecompute(serverMemberId: string): void {
  queue?.enqueue(serverMemberId);
}

/** For tests / graceful shutdown. */
export function drainScoreQueue(): Promise<void> {
  return queue?.drain() ?? Promise.resolve();
}

async function handleRecompute(serverMemberId: string): Promise<void> {
  const result = await recomputeMemberScore(db, serverMemberId);
  if (!result || !result.tierChanged || !client) return;

  // Resolve the Discord identity + guild for role sync + DM.
  const [row] = await db
    .select({
      discordUserId: members.discordUserId,
      username: members.username,
      serverId: serverMembers.serverId,
      discordGuildId: servers.discordGuildId,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .innerJoin(servers, eq(serverMembers.serverId, servers.id))
    .where(eq(serverMembers.id, serverMemberId))
    .limit(1);
  if (!row) return;

  const guild = client.guilds.cache.get(row.discordGuildId);
  if (guild) {
    await syncMemberRole(guild, row.discordUserId, row.serverId, result.current.tier);
  }

  const up = TIER_BY_NAME[result.current.tier].level > TIER_BY_NAME[result.previous.tier].level;
  if (up) {
    await notify(
      client,
      row.discordUserId,
      `🎉 You reached **${TIER_BY_NAME[result.current.tier].label}** in your server — ${result.current.score}/1000.`,
    );
  }
}
