/**
 * Decay worker (§4.13 / §2.8) — daily job.
 *
 * For each tracked member: after a 14-day grace period of inactivity, decay the
 * score by the server's configured rate, with tier-floor protection. Vacation
 * mode and a server-wide pause skip decay. Writes a `decay` score_event.
 */

import { eq } from 'drizzle-orm';
import { DECAY, applyDecay, tierForScore } from '@dcrep/scoring';
import { TIER_BY_NAME } from '@dcrep/shared';
import { db, scoreEvents, servers, serverMembers } from '@dcrep/db';

interface ServerConfig {
  decayPerDay?: number;
  decayPaused?: boolean;
}

export async function runDecay(now: Date = new Date()): Promise<{ processed: number; decayed: number }> {
  const rows = await db
    .select({
      id: serverMembers.id,
      score: serverMembers.score,
      tier: serverMembers.tier,
      highestTier: serverMembers.highestTier,
      lastActive: serverMembers.lastActive,
      vacationMode: serverMembers.vacationMode,
      config: servers.config,
    })
    .from(serverMembers)
    .innerJoin(servers, eq(serverMembers.serverId, servers.id))
    .where(eq(serverMembers.vacationMode, false));

  let decayed = 0;
  for (const row of rows) {
    const cfg = (row.config ?? {}) as ServerConfig;
    const result = applyDecay({
      currentScore: row.score,
      lastActiveAt: row.lastActive,
      now,
      perDay: cfg.decayPerDay ?? DECAY.perDayDefault,
      paused: cfg.decayPaused ?? false,
      highestTierEverHeld: TIER_BY_NAME[row.highestTier],
    });
    if (result.decayApplied <= 0) continue;

    const newTier = tierForScore(result.newScore).tier;
    await db
      .update(serverMembers)
      .set({ score: result.newScore, tier: newTier })
      .where(eq(serverMembers.id, row.id));
    await db.insert(scoreEvents).values({
      serverMemberId: row.id,
      component: 'decay',
      delta: -result.decayApplied,
      reason: `Inactivity decay (${result.daysInactive}d)`,
    });
    decayed++;
  }
  return { processed: rows.length, decayed };
}
