/**
 * Score recomputation — the bridge between stored signals and the scoring
 * engine. Reads a member's last-30-day activity, runs the Q/V/I/C aggregators,
 * applies active penalties, writes the result + a daily history snapshot, and
 * returns before/after so callers can sync roles and notify.
 */

import { and, desc, eq, gte } from 'drizzle-orm';
import {
  CONSISTENCY,
  IMPACT,
  VALIDATION,
  aggregateImpact,
  aggregateQuality,
  aggregateValidation,
  applyDecay,
  capEndorsements,
  computeComposite,
  computeConsistency,
  tierForScore,
  tierLevel,
} from '@dcrep/scoring';
import { dayKey, SYBIL_SUSPECT_WEIGHT, TIER_BY_NAME } from '@dcrep/shared';
import type { ContributionFeatures, Tier } from '@dcrep/shared';
import type { Database } from '../client';
import { getServerScoringConfig } from './scoring-config';
import type { ImpactFeatures } from './impact';
import {
  bookmarks,
  contributions,
  endorsements,
  penalties,
  reactions,
  scoreEvents,
  scoreHistory,
  serverMembers,
} from '../schema/index';

const WINDOW_DAYS = 30;

export interface RecomputeResult {
  serverMemberId: string;
  previous: { score: number; tier: Tier };
  current: { score: number; tier: Tier; q: number; v: number; i: number; c: number; base: number };
  tierChanged: boolean;
}

export async function recomputeMemberScore(
  db: Database,
  serverMemberId: string,
  now: Date = new Date(),
): Promise<RecomputeResult | null> {
  const [member] = await db
    .select()
    .from(serverMembers)
    .where(eq(serverMembers.id, serverMemberId))
    .limit(1);
  if (!member) return null;

  const windowStart = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);

  // ── Quality + consistency source rows ──────────────────────
  const contribRows = await db
    .select({
      id: contributions.id,
      qualityScore: contributions.qualityScore,
      scoredAt: contributions.scoredAt,
      features: contributions.features,
      type: contributions.type,
    })
    .from(contributions)
    .where(
      and(
        eq(contributions.serverMemberId, serverMemberId),
        eq(contributions.voided, false),
        gte(contributions.scoredAt, windowStart),
      ),
    );

  const q = aggregateQuality(contribRows.map((r) => r.qualityScore));

  const activeDayKeys = [
    ...new Set(
      contribRows
        .filter((r) => r.qualityScore >= CONSISTENCY.dailyQualityThreshold)
        .map((r) => dayKey(r.scoredAt)),
    ),
  ];
  const consistency = computeConsistency({ activeDayKeys, now });

  // ── Validation: reactions on this member's contributions ────
  const reactRows = await db
    .select({
      reactorTier: reactions.reactorTier,
      flagged: reactions.isTradingFlagged,
      contributionId: reactions.contributionId,
      at: reactions.createdAt,
    })
    .from(reactions)
    .innerJoin(contributions, eq(reactions.contributionId, contributions.id))
    .where(
      and(
        eq(contributions.serverMemberId, serverMemberId),
        eq(contributions.voided, false),
        gte(reactions.createdAt, windowStart),
      ),
    );

  const reactionTiers: Tier[] = reactRows.map((r) => r.reactorTier);
  const reactionWeightOverrides: (number | null)[] = reactRows.map((r) =>
    r.flagged ? 0.1 : null,
  );

  // Endorsements targeting this member (with endorser tier).
  const endRows = await db
    .select({
      type: endorsements.type,
      endorserId: endorsements.endorserServerMemberId,
      endorserTier: serverMembers.tier,
      sybilFlagged: endorsements.sybilFlagged,
      at: endorsements.createdAt,
    })
    .from(endorsements)
    .innerJoin(serverMembers, eq(endorsements.endorserServerMemberId, serverMembers.id))
    .where(
      and(
        eq(endorsements.targetServerMemberId, serverMemberId),
        eq(endorsements.voided, false),
        gte(endorsements.createdAt, windowStart),
      ),
    );

  const peerRaw = endRows.filter((e) => e.type === 'peer');
  const cappedPeer = capEndorsements(
    peerRaw.map((e) => ({
      endorserId: e.endorserId,
      at: e.at,
      tier: e.endorserTier,
      sybilFlagged: e.sybilFlagged,
    })),
    now,
  );
  const peerEndorserTiers = cappedPeer.map((e) => e.tier);
  // Sybil-flagged endorsements are capped at SYBIL.suspectWeight (mirrors the
  // reaction-trading weight override above).
  const peerEndorserWeightOverrides = cappedPeer.map((e) =>
    e.sybilFlagged
      ? Math.min(VALIDATION.endorsementWeightByTier[e.tier] ?? 0, SYBIL_SUSPECT_WEIGHT)
      : null,
  );
  const modHighValueCount = endRows.filter((e) => e.type === 'mod_high_value').length;

  // Discussion / reach bonuses from stored features.
  let sparkedDiscussionCount = 0;
  let threadReachCount = 0;
  for (const r of contribRows) {
    const f = r.features as ContributionFeatures;
    if ((f?.distinctRepliers ?? 0) >= 3) sparkedDiscussionCount++;
    if ((f?.threadReplies ?? 0) >= 10) threadReachCount++;
  }

  const v = aggregateValidation({
    reactionTiers,
    reactionWeightOverrides,
    peerEndorserTiers,
    peerEndorserWeightOverrides,
    modHighValueCount,
    sparkedDiscussionCount,
    threadReachCount,
  });

  // ── Impact ──────────────────────────────────────────────────
  const bmRows = await db
    .select({ cid: bookmarks.contributionId, by: bookmarks.byServerMemberId })
    .from(bookmarks)
    .innerJoin(contributions, eq(bookmarks.contributionId, contributions.id))
    .where(eq(contributions.serverMemberId, serverMemberId));
  const bmByContribution = new Map<string, Set<string>>();
  for (const b of bmRows) {
    (bmByContribution.get(b.cid) ?? bmByContribution.set(b.cid, new Set()).get(b.cid)!).add(b.by);
  }
  const bookmarkMemberCounts = [...bmByContribution.values()].map((s) => s.size);
  const solvedThreads = contribRows.filter(
    (r) => (r.features as ContributionFeatures & { solved?: boolean })?.solved === true,
  ).length;

  // Reply / cross-channel references count distinct other members (written by
  // recordReference). Longevity: someone else still engaged with the message
  // `longevityDays` after it was posted, by reply, link, thread reply, solve
  // mark or reaction.
  const lastReactionAt = new Map<string, number>();
  for (const r of reactRows) {
    const t = r.at.getTime();
    if (t > (lastReactionAt.get(r.contributionId) ?? 0)) lastReactionAt.set(r.contributionId, t);
  }
  const longevityMs = IMPACT.longevityDays * 86_400_000;
  let replyReferences = 0;
  let crossReferences = 0;
  let longLivedContributions = 0;
  for (const r of contribRows) {
    const f = (r.features ?? {}) as ImpactFeatures;
    replyReferences += f.refBy?.length ?? 0;
    crossReferences += f.xrefBy?.length ?? 0;
    const engagedAt = Math.max(
      f.lastEngagedAt ? Date.parse(f.lastEngagedAt) : 0,
      lastReactionAt.get(r.id) ?? 0,
    );
    if (engagedAt - r.scoredAt.getTime() >= longevityMs) longLivedContributions++;
  }

  const i = aggregateImpact({
    bookmarkMemberCounts,
    replyReferences,
    solvedThreads,
    crossReferences,
    longLivedContributions,
  });

  // ── Penalties ───────────────────────────────────────────────
  const penRows = await db
    .select({ amount: penalties.amount })
    .from(penalties)
    .where(and(eq(penalties.serverMemberId, serverMemberId), eq(penalties.reversed, false)));
  const penaltyPoints = penRows.reduce((s, p) => s + p.amount, 0);

  // ── Composite + persist ─────────────────────────────────────
  // The server's own weights + tier ladder, not the engine defaults. Both are
  // admin-configurable and were previously never read back on the scoring path.
  const scoringConfig = await getServerScoringConfig(db, member.serverId);
  const windowed = computeComposite(
    { Q: q, V: v, I: i, C: consistency.score },
    penaltyPoints,
    scoringConfig.ladder,
    scoringConfig.weights,
  );

  // ── Inactivity decay, applied HERE and only here ────────────
  //
  // Decay used to be a second writer: a daily worker subtracted points from
  // `server_members.score`, and the next recompute recalculated that same column
  // from the 30-day window and wiped the subtraction. Two sources of truth for
  // one column meant scores moved unpredictably, and the worker's tier-floor
  // protection silently evaporated on the member's next message.
  //
  // Now the window is the only source of truth and decay is a deterministic
  // function of it: same stored state always yields the same score, and the
  // floor is honoured on every path rather than in one worker.
  const decay = applyDecay({
    currentScore: windowed.score,
    lastActiveAt: member.lastActive,
    now,
    perDay: scoringConfig.decayPerDay,
    paused: member.vacationMode || scoringConfig.decayPaused,
    highestTierEverHeld: TIER_BY_NAME[member.highestTier] ?? null,
    ladder: scoringConfig.ladder,
  });

  const result =
    decay.decayApplied > 0
      ? {
          ...windowed,
          score: decay.newScore,
          tier: tierForScore(decay.newScore, scoringConfig.ladder).tier,
        }
      : windowed;

  const previous = { score: member.score, tier: member.tier };
  const highestTier =
    tierLevel(result.tier) > tierLevel(member.highestTier) ? result.tier : member.highestTier;

  // ── Score-events ledger (A4) — append the net change attributed to the
  // component that moved most since the last snapshot, so the admin activity
  // feed reflects real, sourced events.
  const [prevSnap] = await db
    .select({
      q: scoreHistory.qScore,
      v: scoreHistory.vScore,
      i: scoreHistory.iScore,
      c: scoreHistory.cScore,
      penalties: scoreHistory.penalties,
      total: scoreHistory.totalScore,
    })
    .from(scoreHistory)
    .where(eq(scoreHistory.serverMemberId, serverMemberId))
    .orderBy(desc(scoreHistory.date))
    .limit(1);

  const totalDelta = result.score - (prevSnap?.total ?? 0);
  if (Math.abs(totalDelta) >= 1) {
    const componentDeltas: Record<'Q' | 'V' | 'I' | 'C' | 'penalty', number> = {
      Q: q - (prevSnap?.q ?? 0),
      V: v - (prevSnap?.v ?? 0),
      I: i - (prevSnap?.i ?? 0),
      C: consistency.score - (prevSnap?.c ?? 0),
      penalty: penaltyPoints - (prevSnap?.penalties ?? 0),
    };
    const dominant = (Object.entries(componentDeltas).sort(
      (a, b) => Math.abs(b[1]) - Math.abs(a[1]),
    )[0]?.[0] ?? 'Q') as 'Q' | 'V' | 'I' | 'C' | 'penalty';
    await db.insert(scoreEvents).values({
      serverMemberId,
      component: decay.decayApplied > 0 ? 'decay' : dominant,
      delta: totalDelta,
      reason:
        decay.decayApplied > 0
          ? `Inactivity decay (${decay.daysInactive}d${decay.floored ? ', tier floor' : ''})`
          : 'recompute',
    });
  }

  await db
    .update(serverMembers)
    .set({ score: result.score, tier: result.tier, highestTier })
    .where(eq(serverMembers.id, serverMemberId));

  await upsertDailyHistory(db, serverMemberId, now, {
    q,
    v,
    i,
    c: consistency.score,
    penalties: penaltyPoints,
    total: result.score,
    tier: result.tier,
  });

  return {
    serverMemberId,
    previous,
    current: { score: result.score, tier: result.tier, q, v, i, c: consistency.score, base: result.base },
    tierChanged: previous.tier !== result.tier,
  };
}

interface HistorySnapshot {
  q: number;
  v: number;
  i: number;
  c: number;
  penalties: number;
  total: number;
  tier: Tier;
}

async function upsertDailyHistory(
  db: Database,
  serverMemberId: string,
  now: Date,
  snap: HistorySnapshot,
): Promise<void> {
  const date = dayKey(now);
  const values = {
    qScore: snap.q,
    vScore: snap.v,
    iScore: snap.i,
    cScore: snap.c,
    penalties: snap.penalties,
    totalScore: snap.total,
    tier: snap.tier,
  };

  // Single atomic upsert against uniq_score_history_member_date. The previous
  // SELECT-then-INSERT/UPDATE let two concurrent recomputes on the same day both
  // miss the read and both insert, producing duplicate daily rows that then
  // corrupted the previous-snapshot delta above.
  await db
    .insert(scoreHistory)
    .values({ serverMemberId, date, ...values })
    .onConflictDoUpdate({
      target: [scoreHistory.serverMemberId, scoreHistory.date],
      set: values,
    });
}
