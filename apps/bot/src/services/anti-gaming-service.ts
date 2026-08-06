/**
 * Anti-gaming service — runs the `@dcrep/anti-gaming` detectors against live
 * storage and applies their actions (flags, automatic penalties, weight
 * adjustments). Event handlers and commands call these; failures are logged
 * and swallowed so detection never breaks the main scoring path.
 *
 * The detectors are pure; this layer is the only place that touches the DB and
 * the score queue on their behalf.
 */

import {
  CONTENT_DUPLICATION,
  ENDORSEMENT_RING,
  MOD_ABUSE,
  REACTION_TRADING,
  SPAM_BURST,
  detectDuplicate,
  detectEndorsementRings,
  detectModAbuse,
  detectReactionRing,
  detectReactionTrading,
  detectReciprocal,
  detectSpamBurst,
  detectSybilClusters,
  isSuspectEndorser,
  type Endorser,
} from '@dcrep/anti-gaming';
import {
  db,
  endorsersForTarget,
  flagTradingReactions,
  flagTradingReactionsAmong,
  hasEndorsementRingCooldown,
  memberContributionCount,
  reactionEventsForPair,
  recentAuthoredMessages,
  recentChannelMessages,
  recentServerReactionEvents,
  recentModEndorseActions,
  recentPeerEndorsementEdges,
  recordAutoPenalty,
  recordFlag,
  voidContributionByMessage,
  voidEndorsementsAmong,
} from '@dcrep/db';
import { queueRecompute } from './score-service.js';

function logFail(scope: string, err: unknown): void {
  console.error(`[anti-gaming] ${scope} failed:`, err);
}

// ─── Reaction trading (messageReactionAdd) ─────────────────────

/**
 * After a reaction, check whether the reactor and author are trading. If so,
 * flag the pair and zero-out (0.1) their mutual reactions, then recompute both.
 */
export async function checkReactionTrading(
  serverId: string,
  reactorServerMemberId: string,
  authorServerMemberId: string,
): Promise<void> {
  if (reactorServerMemberId === authorServerMemberId) return;
  try {
    const events = await reactionEventsForPair(
      db,
      reactorServerMemberId,
      authorServerMemberId,
      REACTION_TRADING.windowHours,
    );
    const result = detectReactionTrading(reactorServerMemberId, authorServerMemberId, events);
    if (!result.flagged) return;

    await recordFlag(db, {
      serverId,
      flagType: 'reaction_trading',
      involvedMemberIds: result.involvedMemberIds,
      evidence: result.evidence,
    });
    const affected = await flagTradingReactions(
      db,
      reactorServerMemberId,
      authorServerMemberId,
      REACTION_TRADING.windowHours,
    );
    for (const id of affected) queueRecompute(id);
  } catch (err) {
    logFail('reaction-trading', err);
  }
}

/**
 * Sweep a server's reaction graph for a rotating ring.
 *
 * `detectReactionRing` has existed, been exported and been unit-tested since the
 * detector was written — including a test asserting that pairwise detection
 * misses exactly the case it catches — but nothing ever called it. A correct
 * algorithm that is never invoked stops no one.
 *
 * It runs as a sweep rather than per reaction because a ring is a property of
 * the whole graph, not of the edge that happened to arrive last: checking on
 * every reaction would re-read the server's entire 72h log thousands of times a
 * day to answer a question whose answer changes slowly.
 *
 * Returns the members whose scores need recomputing.
 */
export async function sweepReactionRings(serverId: string): Promise<string[]> {
  try {
    const events = await recentServerReactionEvents(
      db,
      serverId,
      REACTION_TRADING.windowHours,
    );
    if (events.length === 0) return [];

    const result = detectReactionRing(events);
    if (!result.flagged) return [];

    await recordFlag(db, {
      serverId,
      flagType: 'reaction_trading',
      involvedMemberIds: result.involvedMemberIds,
      evidence: { ...result.evidence, source: 'ring_sweep' },
    });
    const affected = await flagTradingReactionsAmong(
      db,
      result.involvedMemberIds,
      REACTION_TRADING.windowHours,
    );
    for (const id of affected) queueRecompute(id);
    console.warn(
      `[anti-gaming] reaction ring in server ${serverId}: ${result.involvedMemberIds.length} members`,
    );
    return affected;
  } catch (err) {
    logFail('reaction-ring-sweep', err);
    return [];
  }
}

// ─── Endorsement integrity (/endorse) ──────────────────────────

/**
 * Decide whether a prospective endorser should be sybil-flagged at insert time
 * (new / zero-contribution account). Caller stores the flag on the endorsement.
 */
export async function screenEndorser(
  endorserServerMemberId: string,
  accountCreatedAt: Date | null,
): Promise<boolean> {
  try {
    const contributionCount = await memberContributionCount(db, endorserServerMemberId);
    const endorser: Endorser = {
      endorserId: endorserServerMemberId,
      targetId: '', // unused by isSuspectEndorser
      accountCreatedAt: accountCreatedAt ?? new Date(0),
      contributionCount,
      at: new Date(),
    };
    return isSuspectEndorser(endorser);
  } catch (err) {
    logFail('screen-endorser', err);
    return false;
  }
}

/** True if the member is under an active endorsement-ring cooldown. */
export async function endorserOnRingCooldown(
  serverId: string,
  serverMemberId: string,
): Promise<boolean> {
  try {
    return await hasEndorsementRingCooldown(
      db,
      serverId,
      serverMemberId,
      ENDORSEMENT_RING.cooldownDays,
    );
  } catch (err) {
    logFail('ring-cooldown', err);
    return false;
  }
}

/**
 * After an endorsement, scan the server's recent endorsement graph for rings /
 * immediate reciprocals and the target's endorsers for a sybil cluster. Flags,
 * voids ring endorsements, and recomputes affected members.
 */
export async function checkEndorsementIntegrity(
  serverId: string,
  targetServerMemberId: string,
): Promise<void> {
  try {
    const edges = await recentPeerEndorsementEdges(db, serverId, ENDORSEMENT_RING.cooldownDays);
    const rings = [...detectEndorsementRings(edges), ...detectReciprocal(edges)];
    for (const ring of rings) {
      await recordFlag(db, {
        serverId,
        flagType: 'endorsement_ring',
        involvedMemberIds: ring.involvedMemberIds,
        evidence: ring.evidence,
      });
      const targets = await voidEndorsementsAmong(db, ring.involvedMemberIds);
      for (const id of targets) queueRecompute(id);
    }
  } catch (err) {
    logFail('endorsement-rings', err);
  }

  try {
    const endorsers = await endorsersForTarget(db, targetServerMemberId, 30);
    const clusters = detectSybilClusters(endorsers);
    for (const cluster of clusters) {
      await recordFlag(db, {
        serverId,
        flagType: 'sybil',
        involvedMemberIds: cluster.involvedMemberIds,
        evidence: cluster.evidence,
      });
      // Per-endorsement down-weighting is already applied via `sybilFlagged`;
      // recompute the target so the cluster's reduced weight takes effect.
      queueRecompute(targetServerMemberId);
    }
  } catch (err) {
    logFail('sybil', err);
  }
}

// ─── Mod abuse (/mod endorse) ──────────────────────────────────

/**
 * Flag a mod repeatedly endorsing the same target (>= 3 in 7 days). Self-
 * endorsement is blocked at the command layer.
 */
export async function checkModEndorseAbuse(
  serverId: string,
  actorServerMemberId: string,
): Promise<void> {
  try {
    const actions = await recentModEndorseActions(db, actorServerMemberId, MOD_ABUSE.windowDays);
    const results = detectModAbuse(actions);
    for (const result of results) {
      await recordFlag(db, {
        serverId,
        flagType: 'mod_abuse',
        involvedMemberIds: result.involvedMemberIds,
        evidence: result.evidence,
      });
    }
  } catch (err) {
    logFail('mod-abuse', err);
  }
}

// ─── Spam burst (messageCreate) ────────────────────────────────

/**
 * Detect a spam burst from the member's recent messages in this channel.
 * The 3rd repeated burst applies a −15 penalty + 2h cooldown; earlier bursts
 * only raise a flag. Returns true if a penalty was applied (caller recomputes).
 */
export async function checkSpamBurst(
  serverId: string,
  serverMemberId: string,
  channelDiscordId: string,
): Promise<boolean> {
  try {
    const messages = await recentChannelMessages(
      db,
      serverMemberId,
      channelDiscordId,
      SPAM_BURST.windowMinutes,
    );
    const result = detectSpamBurst(serverMemberId, messages);
    if (!result.flagged) return false;

    await recordFlag(db, {
      serverId,
      flagType: 'spam_burst',
      involvedMemberIds: result.involvedMemberIds,
      evidence: result.evidence,
    });
    if (result.action.penaltyPoints) {
      await recordAutoPenalty(db, {
        serverMemberId,
        type: 'spam_burst',
        amount: result.action.penaltyPoints,
        reason: `Spam burst: ${result.evidence.bursts ?? '?'} bursts within ${SPAM_BURST.windowMinutes}m`,
      });
      return true;
    }
  } catch (err) {
    logFail('spam-burst', err);
  }
  return false;
}

// ─── Content duplication (messageCreate) ───────────────────────

/**
 * Compare a just-stored message against the member's prior messages (7-day
 * window). On a near-duplicate (>= 80% cosine), void the contribution, apply a
 * −5 penalty, flag it, and recompute. Returns true if flagged.
 */
export async function checkContentDuplication(
  serverId: string,
  serverMemberId: string,
  candidate: { messageId: string; content: string },
): Promise<boolean> {
  try {
    const prior = await recentAuthoredMessages(db, serverMemberId, CONTENT_DUPLICATION.windowDays);
    const result = detectDuplicate(
      serverMemberId,
      { id: candidate.messageId, content: candidate.content, at: new Date() },
      prior,
    );
    if (!result.flagged) return false;

    await voidContributionByMessage(db, candidate.messageId);
    await recordFlag(db, {
      serverId,
      flagType: 'content_duplication',
      involvedMemberIds: result.involvedMemberIds,
      evidence: result.evidence,
    });
    if (result.action.penaltyPoints) {
      await recordAutoPenalty(db, {
        serverMemberId,
        type: 'duplicate',
        amount: result.action.penaltyPoints,
        reason: `Duplicate content (${Math.round(Number(result.evidence.similarity ?? 0) * 100)}% similar)`,
      });
    }
    queueRecompute(serverMemberId);
    return true;
  } catch (err) {
    logFail('content-duplication', err);
  }
  return false;
}
