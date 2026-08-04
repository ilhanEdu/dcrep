/**
 * Per-server scoring configuration — the bridge between what admins save and
 * what the scoring engine actually uses.
 *
 * Both knobs (`servers.config.weights` and the `tier_configs` ladder) were
 * previously write-only: the admin UI persisted and re-rendered them, but no
 * scoring code path ever read them back, so custom weights and custom tier
 * thresholds had no effect on any score. This module is the missing read side.
 *
 * Invalid or incomplete config always degrades to the engine defaults rather
 * than to a partially-applied config — mis-scoring a whole server silently is
 * far worse than ignoring one bad edit.
 */

import { and, eq, gt, lt } from 'drizzle-orm';
import {
  COMPONENT_WEIGHTS,
  DECAY,
  buildLadder,
  normalizeWeights,
  type ComponentWeights,
} from '@dcrep/scoring';
import { DEFAULT_TIERS } from '@dcrep/shared';
import type { TierDefinition } from '@dcrep/shared';
import type { Database } from '../client';
import { serverMembers, servers, tierConfigs } from '../schema/index';

export interface ServerScoringConfig {
  /** Fractions summing to 1.0, ready for `computeComposite`. */
  weights: ComponentWeights;
  ladder: readonly TierDefinition[];
  /** Points of inactivity decay per day, clamped by the engine to its bounds. */
  decayPerDay: number;
  /** Server-wide decay pause (e.g. during a community hiatus). */
  decayPaused: boolean;
  /** True when either knob differs from the engine default (useful for admin UI). */
  customized: boolean;
}

const DEFAULTS: ServerScoringConfig = {
  weights: COMPONENT_WEIGHTS,
  ladder: DEFAULT_TIERS,
  decayPerDay: DECAY.perDayDefault,
  decayPaused: false,
  customized: false,
};

/**
 * Recompute runs on every scored message, so the two extra reads are cached
 * briefly. The TTL is the worst-case delay before a config edit takes effect;
 * keep it short enough that an admin editing weights sees the change during
 * the same session.
 */
const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { value: ServerScoringConfig; expiresAt: number }>();

/** Drop a server's cached config immediately after an admin edit. */
export function invalidateScoringConfig(serverId?: string): void {
  if (serverId) cache.delete(serverId);
  else cache.clear();
}

/**
 * Members eligible for inactivity decay, in keyset-paginated batches.
 *
 * The decay worker used to `SELECT` every member row on the platform into
 * memory with no LIMIT and no partitioning, then issue two writes each in a
 * serial loop — which OOMs a 512MB VM well before the member counts this
 * product is aiming at. Filtering to members who can actually decay (past the
 * grace period, non-zero score, not on vacation) usually reduces this to a
 * small fraction of the table.
 */
export async function decayCandidates(
  db: Database,
  opts: { graceDays: number; afterId?: string; limit?: number; now?: Date },
): Promise<{ id: string; serverId: string }[]> {
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - opts.graceDays * 86_400_000);

  return db
    .select({ id: serverMembers.id, serverId: serverMembers.serverId })
    .from(serverMembers)
    .where(
      and(
        eq(serverMembers.vacationMode, false),
        gt(serverMembers.score, 0),
        lt(serverMembers.lastActive, cutoff),
        opts.afterId ? gt(serverMembers.id, opts.afterId) : undefined,
      ),
    )
    .orderBy(serverMembers.id)
    .limit(opts.limit ?? 500);
}

export async function getServerScoringConfig(
  db: Database,
  serverId: string,
): Promise<ServerScoringConfig> {
  const now = Date.now();
  const hit = cache.get(serverId);
  if (hit && hit.expiresAt > now) return hit.value;

  let value = DEFAULTS;
  try {
    const [[server], tiers] = await Promise.all([
      db.select({ config: servers.config }).from(servers).where(eq(servers.id, serverId)).limit(1),
      db
        .select({ tierNumber: tierConfigs.tierNumber, minScore: tierConfigs.minScore })
        .from(tierConfigs)
        .where(eq(tierConfigs.serverId, serverId)),
    ]);

    const config = (server?.config ?? {}) as Record<string, unknown>;
    const weights = normalizeWeights(config.weights);
    const ladder = tiers.length ? buildLadder(tiers) : null;

    const rawDecay = Number(config.decayPerDay);
    const decayPerDay = Number.isFinite(rawDecay)
      ? Math.min(DECAY.perDayMax, Math.max(DECAY.perDayMin, rawDecay))
      : DECAY.perDayDefault;

    value = {
      weights: weights ?? COMPONENT_WEIGHTS,
      ladder: ladder ?? DEFAULT_TIERS,
      decayPerDay,
      decayPaused: config.decayPaused === true,
      customized: weights !== null || ladder !== null,
    };
  } catch {
    // A config read failure must not stop scoring — fall back to defaults and
    // don't cache the failure, so the next recompute retries.
    return DEFAULTS;
  }

  // Bound the cache so a large install can't grow it without limit.
  if (cache.size > 5_000) cache.clear();
  cache.set(serverId, { value, expiresAt: now + CACHE_TTL_MS });
  return value;
}
