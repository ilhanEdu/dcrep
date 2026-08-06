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
import {
  claimRecomputeBacklog,
  createNotification,
  db,
  dequeueRecompute,
  enqueueRecompute,
  members,
  recomputeMemberScore,
  servers,
  serverMembers,
} from '@dcrep/db';
import { TIER_BY_NAME } from '@dcrep/shared';
import { createInMemoryScoreQueue, type ScoreQueue } from '../queue/score-queue.js';
import { syncMemberRole } from '../utils/role-sync.js';
import { notify } from '../utils/dm-notifier.js';

let client: Client | null = null;
let queue: ScoreQueue | null = null;

/**
 * Concurrent recomputes. Each does ~8 sequential queries against a pool of 10
 * connections, so this stays below the pool size — the bot still needs
 * connections for event handlers while a backlog drains.
 */
const RECOMPUTE_CONCURRENCY = Number(process.env.RECOMPUTE_CONCURRENCY) || 6;

/** Backlog rows claimed per replay pass (see replayRecomputeBacklog). */
const BACKLOG_CHUNK = 200;

export function initScoreService(c: Client): void {
  client = c;
  queue = createInMemoryScoreQueue(handleRecompute, {
    debounceMs: 1500,
    // A member posting continuously must still be recomputed; without this the
    // sliding debounce would push their timer out indefinitely.
    maxWaitMs: 15_000,
    maxConcurrent: RECOMPUTE_CONCURRENCY,
    onError: (err, id) => console.error(`[score] recompute failed for ${id}:`, err),
  });
}

export function queueRecompute(serverMemberId: string): void {
  // Persist first (durable WAL), then coalesce via the in-memory debounce.
  void enqueueRecompute(db, serverMemberId).catch((err) =>
    console.error(`[score] durable enqueue failed for ${serverMemberId}:`, err),
  );
  queue?.enqueue(serverMemberId);
}

/** For tests / graceful shutdown. */
export function drainScoreQueue(): Promise<void> {
  return queue?.drain() ?? Promise.resolve();
}

/**
 * Replay any recomputes left in the durable queue after a restart/outage
 * (§4.15). Called once the gateway is ready.
 */
export async function replayRecomputeBacklog(): Promise<void> {
  try {
    let total = 0;
    // Claim and drain in chunks rather than pulling the whole backlog at once.
    // Enqueuing thousands of ids together used to fire them all after a single
    // debounce window, saturating the connection pool on every restart; each
    // chunk now finishes before the next is claimed.
    for (;;) {
      const ids = await claimRecomputeBacklog(db, BACKLOG_CHUNK);
      if (ids.length === 0) break;
      total += ids.length;
      for (const id of ids) queue?.enqueue(id);
      await queue?.drain();
      if (ids.length < BACKLOG_CHUNK) break;
    }
    if (total > 0) {
      console.log(`[score] replayed ${total} queued recompute(s) from durable backlog`);
    }
  } catch (err) {
    console.error('[score] backlog replay failed:', err);
  }
}

async function handleRecompute(serverMemberId: string): Promise<void> {
  const result = await recomputeMemberScore(db, serverMemberId);
  // Processed — clear it from the durable queue regardless of tier change.
  await dequeueRecompute(db, [serverMemberId]).catch(() => {});
  if (!result || !result.tierChanged || !client) return;

  // Resolve the Discord identity + guild for role sync + DM.
  const [row] = await db
    .select({
      discordUserId: members.discordUserId,
      serverName: servers.name,
      serverId: serverMembers.serverId,
      discordGuildId: servers.discordGuildId,
      announcementChannelId: servers.announcementChannelId,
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

  // In-app notification (bell) for every tier change (A3).
  await createNotification(db, {
    serverMemberId,
    type: 'tier_change',
    title: up
      ? `You reached ${TIER_BY_NAME[result.current.tier].label}`
      : `Your tier changed to ${TIER_BY_NAME[result.current.tier].label}`,
    body: `${result.current.score}/1000 in ${row.serverName || 'your server'}.`,
    data: { from: result.previous.tier, to: result.current.tier, score: result.current.score },
  }).catch((err) => console.error('[notify] tier_change failed:', err));

  if (up) {
    await notify(
      client,
      row.discordUserId,
      `🎉 You reached **${TIER_BY_NAME[result.current.tier].label}** in your server — ${result.current.score}/1000.`,
    );

    // §6.10 — shout out milestone promotions (Veteran+) in the announcement channel.
    if (row.announcementChannelId && TIER_BY_NAME[result.current.tier].level >= 4) {
      try {
        const channel = await client.channels.fetch(row.announcementChannelId);
        if (channel && channel.isTextBased() && 'send' in channel) {
          await channel.send(
            `🏅 Congratulations <@${row.discordUserId}> — promoted to **${TIER_BY_NAME[result.current.tier].label}** (${result.current.score}/1000)!`,
          );
        }
      } catch {
        // Missing access / deleted channel — ignore.
      }
    }
  }
}
