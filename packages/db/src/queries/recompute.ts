/**
 * Score recomputation — the bridge between stored signals and the scoring
 * engine. Reads a member's last-30-day activity, runs the Q/V/I/C aggregators,
 * applies active penalties, writes the result + a daily history snapshot, and
 * returns before/after so callers can sync roles and notify.
 */

import { and, eq, gte } from 'drizzle-orm';
import {
  CONSISTENCY,
  aggregateImpact,
  aggregateQuality,
  aggregateValidation,
  capEndorsements,
  computeComposite,
  computeConsistency,
  tierLevel,
} from '@dcrep/scoring';
import { dayKey } from '@dcrep/shared';
import type { ContributionFeatures, Tier } from '@dcrep/shared';
import type { Database } from '../client';
import {
  bookmarks,
  contributions,
  endorsements,
  penalties,
  reactions,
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
    .select({ reactorTier: reactions.reactorTier, flagged: reactions.isTradingFlagged })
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
    peerRaw.map((e) => ({ endorserId: e.endorserId, at: e.at, tier: e.endorserTier })),
    now,
  );
  const peerEndorserTiers = cappedPeer.map((e) => e.tier);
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
    modHighValueCount,
    sparkedDiscussionCount,
    threadReachCount,
  });

  // ── Impact: bookmarks + solved threads ──────────────────────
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

  const i = aggregateImpact({
    bookmarkMemberCounts,
    replyReferences: 0,
    solvedThreads,
    crossReferences: 0,
    longLivedContributions: 0,
  });

  // ── Penalties ───────────────────────────────────────────────
  const penRows = await db
    .select({ amount: penalties.amount })
    .from(penalties)
    .where(and(eq(penalties.serverMemberId, serverMemberId), eq(penalties.reversed, false)));
  const penaltyPoints = penRows.reduce((s, p) => s + p.amount, 0);

  // ── Composite + persist ─────────────────────────────────────
  const result = computeComposite({ Q: q, V: v, I: i, C: consistency.score }, penaltyPoints);

  const previous = { score: member.score, tier: member.tier };
  const highestTier =
    tierLevel(result.tier) > tierLevel(member.highestTier) ? result.tier : member.highestTier;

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
  const existing = await db
    .select({ id: scoreHistory.id })
    .from(scoreHistory)
    .where(and(eq(scoreHistory.serverMemberId, serverMemberId), eq(scoreHistory.date, date)))
    .limit(1);

  const values = {
    qScore: snap.q,
    vScore: snap.v,
    iScore: snap.i,
    cScore: snap.c,
    penalties: snap.penalties,
    totalScore: snap.total,
    tier: snap.tier,
  };

  if (existing[0]) {
    await db.update(scoreHistory).set(values).where(eq(scoreHistory.id, existing[0].id));
  } else {
    await db.insert(scoreHistory).values({ serverMemberId, date, ...values });
  }
}
