/**
 * Anti-gaming persistence + the read models the detectors operate over.
 *
 * The detection logic itself lives in `@dcrep/anti-gaming` (pure functions).
 * These helpers fetch the event history each detector needs, persist surfaced
 * flags + automatic penalties, and apply the immediate weight actions
 * (trading-flagged reactions, voided ring endorsements). Recomputation honors
 * those columns, so a flag's effect on the score is just the next recompute.
 */

import { and, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import type { ChannelType, ContributionFeatures, FlagType, PenaltyType } from '@dcrep/shared';
import type { Database } from '../client';
import {
  antiGamingFlags,
  contributions,
  endorsements,
  members,
  penalties,
  reactions,
  serverMembers,
} from '../schema/index';

// ─── Flag + penalty persistence ────────────────────────────────

export interface RecordFlagInput {
  serverId: string;
  flagType: FlagType;
  involvedMemberIds: string[];
  evidence: Record<string, unknown>;
}

/** Persist a pending anti-gaming flag for mod review. Returns its id. */
export async function recordFlag(db: Database, input: RecordFlagInput): Promise<string> {
  const [row] = await db
    .insert(antiGamingFlags)
    .values({
      serverId: input.serverId,
      flagType: input.flagType,
      involvedMemberIds: input.involvedMemberIds,
      evidence: input.evidence,
    })
    .returning({ id: antiGamingFlags.id });
  return row!.id;
}

// ─── Member report guard (/modflag abuse control) ──────────────

/** How many member reports one reporter may file within the window. */
export const MEMBER_REPORT_WINDOW_MIN = 10;
export const MEMBER_REPORT_MAX_PER_WINDOW = 3;

export type MemberReportGuard = 'ok' | 'duplicate' | 'rate_limited';

/**
 * Gate a `/modflag` member report before it's written:
 *  - `duplicate`    — this reporter already has a pending report on this target.
 *  - `rate_limited` — this reporter filed too many reports in the window.
 *  - `ok`           — safe to record.
 *
 * Keeps trolls from flooding the mod queue. Member reports never touch a score
 * directly, so this is purely queue-hygiene.
 */
export async function memberReportGuard(
  db: Database,
  reporterServerMemberId: string,
  targetServerMemberId: string,
): Promise<MemberReportGuard> {
  const isMemberReport = sql`${antiGamingFlags.evidence}->>'source' = 'member_report'`;
  const byReporter = sql`${antiGamingFlags.evidence}->>'reportedBy' = ${reporterServerMemberId}`;

  const [dupe] = await db
    .select({ id: antiGamingFlags.id })
    .from(antiGamingFlags)
    .where(
      and(
        eq(antiGamingFlags.status, 'pending'),
        isMemberReport,
        byReporter,
        sql`${antiGamingFlags.involvedMemberIds} @> ${JSON.stringify([targetServerMemberId])}::jsonb`,
      ),
    )
    .limit(1);
  if (dupe) return 'duplicate';

  const since = new Date(Date.now() - MEMBER_REPORT_WINDOW_MIN * 60_000);
  const counted = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(antiGamingFlags)
    .where(and(isMemberReport, byReporter, gte(antiGamingFlags.createdAt, since)));
  if ((counted[0]?.count ?? 0) >= MEMBER_REPORT_MAX_PER_WINDOW) return 'rate_limited';

  return 'ok';
}

export interface AutoPenaltyInput {
  serverMemberId: string;
  type: PenaltyType;
  amount: number;
  reason: string;
}

/** Record an automatic (system-applied) penalty. */
export async function recordAutoPenalty(db: Database, input: AutoPenaltyInput): Promise<void> {
  await db.insert(penalties).values({
    serverMemberId: input.serverMemberId,
    type: input.type,
    amount: input.amount,
    reason: input.reason,
    isAutomatic: true,
    // Automatic anti-gaming penalties are reversible on successful appeal.
    isReversible: true,
  });
}

// ─── Reaction trading ──────────────────────────────────────────

export interface PairReactionEvent {
  reactorId: string;
  authorId: string;
  at: Date;
}

/**
 * Reactions exchanged between two members within the window, shaped for
 * `detectReactionTrading`. Ids are server-member ids.
 */
export async function reactionEventsForPair(
  db: Database,
  memberAId: string,
  memberBId: string,
  sinceHours: number,
): Promise<PairReactionEvent[]> {
  const since = new Date(Date.now() - sinceHours * 3_600_000);
  const rows = await db
    .select({
      reactorId: reactions.reactorServerMemberId,
      authorId: contributions.serverMemberId,
      at: reactions.createdAt,
    })
    .from(reactions)
    .innerJoin(contributions, eq(reactions.contributionId, contributions.id))
    .where(
      and(
        inArray(reactions.reactorServerMemberId, [memberAId, memberBId]),
        inArray(contributions.serverMemberId, [memberAId, memberBId]),
        gte(reactions.createdAt, since),
      ),
    );
  return rows;
}

/**
 * Servers worth sweeping — those with reaction activity inside the window.
 *
 * Scanning every registered server would spend the whole sweep on servers that
 * are dormant or still in setup, which by definition cannot contain a live ring.
 */
export async function activeServerIds(
  db: Database,
  limit = 500,
  sinceHours = 72,
): Promise<string[]> {
  const since = new Date(Date.now() - sinceHours * 3_600_000);
  const rows = await db
    .selectDistinct({ serverId: serverMembers.serverId })
    .from(reactions)
    .innerJoin(contributions, eq(reactions.contributionId, contributions.id))
    .innerJoin(serverMembers, eq(contributions.serverMemberId, serverMembers.id))
    .where(gte(reactions.createdAt, since))
    .limit(limit);
  return rows.map((r) => r.serverId);
}

/**
 * Every reactor→author edge in a server within the window.
 *
 * Pairwise trading is detectable from one pair's history, but a rotating ring
 * (A→B→C→A) is never mutual between any single pair — it is only visible in the
 * whole graph. This is the read behind that scan.
 *
 * Bounded: a busy server's 72h reaction log is large, and the ring detector is
 * superlinear in edges. The newest `limit` rows are the ones a live ring is
 * operating in; an older ring will already have been caught by an earlier sweep.
 */
export async function recentServerReactionEvents(
  db: Database,
  serverId: string,
  sinceHours: number,
  limit = 20_000,
): Promise<PairReactionEvent[]> {
  const since = new Date(Date.now() - sinceHours * 3_600_000);
  return db
    .select({
      reactorId: reactions.reactorServerMemberId,
      authorId: contributions.serverMemberId,
      at: reactions.createdAt,
    })
    .from(reactions)
    .innerJoin(contributions, eq(reactions.contributionId, contributions.id))
    .innerJoin(serverMembers, eq(contributions.serverMemberId, serverMembers.id))
    .where(and(eq(serverMembers.serverId, serverId), gte(reactions.createdAt, since)))
    .orderBy(desc(reactions.createdAt))
    .limit(limit);
}

/**
 * Trading-flag every reaction exchanged *within* a group, in any direction.
 *
 * The pair version below is this with a group of two; a detected ring needs the
 * general case. Reactions the group gave to outsiders are untouched — only the
 * edges inside the loop are the fabricated ones.
 */
export async function flagTradingReactionsAmong(
  db: Database,
  memberIds: string[],
  sinceHours: number,
): Promise<string[]> {
  if (memberIds.length < 2) return [];
  const since = new Date(Date.now() - sinceHours * 3_600_000);
  const contribIds = await db
    .select({ id: contributions.id })
    .from(contributions)
    .where(inArray(contributions.serverMemberId, memberIds));
  if (contribIds.length === 0) return [];

  await db
    .update(reactions)
    .set({ isTradingFlagged: true })
    .where(
      and(
        inArray(
          reactions.contributionId,
          contribIds.map((c) => c.id),
        ),
        inArray(reactions.reactorServerMemberId, memberIds),
        gte(reactions.createdAt, since),
      ),
    );
  return [...new Set(memberIds)];
}

/**
 * Mark every reaction exchanged between the pair (either direction, within the
 * window) as trading-flagged so recompute weights them at 0.1. Returns the two
 * member ids whose scores should be recomputed.
 */
export async function flagTradingReactions(
  db: Database,
  memberAId: string,
  memberBId: string,
  sinceHours: number,
): Promise<string[]> {
  const since = new Date(Date.now() - sinceHours * 3_600_000);
  const contribIds = await db
    .select({ id: contributions.id })
    .from(contributions)
    .where(inArray(contributions.serverMemberId, [memberAId, memberBId]));
  if (contribIds.length === 0) return [];

  await db
    .update(reactions)
    .set({ isTradingFlagged: true })
    .where(
      and(
        inArray(
          reactions.contributionId,
          contribIds.map((c) => c.id),
        ),
        inArray(reactions.reactorServerMemberId, [memberAId, memberBId]),
        gte(reactions.createdAt, since),
      ),
    );
  return [memberAId, memberBId];
}

// ─── Endorsement rings ─────────────────────────────────────────

export interface EndorsementEdgeRow {
  endorserId: string;
  targetId: string;
  at: Date;
}

/** Peer endorsement edges within a server over the window (for ring detection). */
export async function recentPeerEndorsementEdges(
  db: Database,
  serverId: string,
  sinceDays: number,
): Promise<EndorsementEdgeRow[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000);
  const rows = await db
    .select({
      endorserId: endorsements.endorserServerMemberId,
      targetId: endorsements.targetServerMemberId,
      at: endorsements.createdAt,
    })
    .from(endorsements)
    .innerJoin(serverMembers, eq(endorsements.endorserServerMemberId, serverMembers.id))
    .where(
      and(
        eq(serverMembers.serverId, serverId),
        eq(endorsements.type, 'peer'),
        eq(endorsements.voided, false),
        gte(endorsements.createdAt, since),
      ),
    );
  return rows;
}

/**
 * Void peer endorsements among a set of members (a detected ring), so they
 * stop counting toward V. Returns the target member ids to recompute.
 */
export async function voidEndorsementsAmong(
  db: Database,
  memberIds: string[],
): Promise<string[]> {
  if (memberIds.length < 2) return [];
  const rows = await db
    .update(endorsements)
    .set({ voided: true })
    .where(
      and(
        eq(endorsements.type, 'peer'),
        eq(endorsements.voided, false),
        inArray(endorsements.endorserServerMemberId, memberIds),
        inArray(endorsements.targetServerMemberId, memberIds),
      ),
    )
    .returning({ targetId: endorsements.targetServerMemberId });
  return [...new Set(rows.map((r) => r.targetId))];
}

/**
 * Void all peer endorsements GIVEN by a member (e.g. on ban, §16 #3).
 * Returns the affected target ids to recompute.
 */
export async function voidEndorsementsByEndorser(
  db: Database,
  endorserServerMemberId: string,
): Promise<string[]> {
  const rows = await db
    .update(endorsements)
    .set({ voided: true })
    .where(
      and(
        eq(endorsements.endorserServerMemberId, endorserServerMemberId),
        eq(endorsements.voided, false),
      ),
    )
    .returning({ targetId: endorsements.targetServerMemberId });
  return [...new Set(rows.map((r) => r.targetId))];
}

/**
 * True if the endorser is currently under an endorsement-ring cooldown — i.e.
 * implicated in a ring flag raised within the cooldown window.
 */
export async function hasEndorsementRingCooldown(
  db: Database,
  serverId: string,
  serverMemberId: string,
  cooldownDays: number,
): Promise<boolean> {
  const since = new Date(Date.now() - cooldownDays * 86_400_000);
  const rows = await db
    .select({ id: antiGamingFlags.id })
    .from(antiGamingFlags)
    .where(
      and(
        eq(antiGamingFlags.serverId, serverId),
        eq(antiGamingFlags.flagType, 'endorsement_ring'),
        gte(antiGamingFlags.createdAt, since),
        sql`${antiGamingFlags.involvedMemberIds} @> ${JSON.stringify([serverMemberId])}::jsonb`,
        ne(antiGamingFlags.status, 'dismissed'),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

// ─── Sybil ─────────────────────────────────────────────────────

export interface SuspectEndorserRow {
  endorserId: string;
  targetId: string;
  accountCreatedAt: Date;
  contributionCount: number;
  at: Date;
}

/** Count of non-voided contributions a member has authored. */
export async function memberContributionCount(
  db: Database,
  serverMemberId: string,
): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(contributions)
    .where(
      and(eq(contributions.serverMemberId, serverMemberId), eq(contributions.voided, false)),
    );
  return row?.n ?? 0;
}

/**
 * Peer endorsers of a target with the account age + contribution count the
 * sybil detector needs. Endorsers missing an account-creation date are treated
 * as epoch (i.e. old) so they aren't falsely flagged.
 */
export async function endorsersForTarget(
  db: Database,
  targetServerMemberId: string,
  sinceDays: number,
): Promise<SuspectEndorserRow[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000);
  const rows = await db
    .select({
      endorserId: endorsements.endorserServerMemberId,
      accountCreatedAt: members.accountCreatedAt,
      at: endorsements.createdAt,
    })
    .from(endorsements)
    .innerJoin(serverMembers, eq(endorsements.endorserServerMemberId, serverMembers.id))
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(
      and(
        eq(endorsements.targetServerMemberId, targetServerMemberId),
        eq(endorsements.type, 'peer'),
        eq(endorsements.voided, false),
        gte(endorsements.createdAt, since),
      ),
    );
  if (rows.length === 0) return [];

  const endorserIds = [...new Set(rows.map((r) => r.endorserId))];
  const counts = await db
    .select({ smId: contributions.serverMemberId, n: sql<number>`count(*)::int` })
    .from(contributions)
    .where(
      and(inArray(contributions.serverMemberId, endorserIds), eq(contributions.voided, false)),
    )
    .groupBy(contributions.serverMemberId);
  const countById = new Map(counts.map((c) => [c.smId, c.n]));

  return rows.map((r) => ({
    endorserId: r.endorserId,
    targetId: targetServerMemberId,
    accountCreatedAt: r.accountCreatedAt ?? new Date(0),
    contributionCount: countById.get(r.endorserId) ?? 0,
    at: r.at,
  }));
}

// ─── Mod abuse ─────────────────────────────────────────────────

export interface ModEndorseActionRow {
  actorId: string;
  targetId: string;
  type: 'endorse';
  at: Date;
}

/** A mod's recent endorsement actions, shaped for `detectModAbuse`. */
export async function recentModEndorseActions(
  db: Database,
  actorServerMemberId: string,
  sinceDays: number,
): Promise<ModEndorseActionRow[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000);
  const rows = await db
    .select({ targetId: endorsements.targetServerMemberId, at: endorsements.createdAt })
    .from(endorsements)
    .where(
      and(
        eq(endorsements.endorserServerMemberId, actorServerMemberId),
        gte(endorsements.createdAt, since),
      ),
    );
  return rows.map((r) => ({ actorId: actorServerMemberId, targetId: r.targetId, type: 'endorse', at: r.at }));
}

// ─── Content duplication ───────────────────────────────────────

export interface AuthoredMessageRow {
  id: string;
  content: string;
  at: Date;
}

/**
 * Cap on how many prior messages the duplicate check compares against.
 *
 * The caller runs an O(n) cosine over this set on *every* message its author
 * sends, so an unbounded 7-day window meant a prolific member paid a cost that
 * grew with their own activity — the people the product most wants to keep are
 * the ones it punished.
 *
 * The cap counts *distinct* content, not messages. Capping raw messages made
 * the detector evadable by volume: a farm posting 600 near-identical messages a
 * week pushed its own earlier copies out of a 500-message window, so the
 * repetition became invisible precisely as it got worse. Deduplicating by
 * content hash first means the bound is on how much *variety* a member has
 * produced — a genuine high-volume contributor writes hundreds of different
 * things and stays well inside it, while a farm cycling twenty templates
 * occupies twenty slots no matter how many times it posts them.
 */
export const DUPLICATE_SCAN_LIMIT = 500;

/** A member's recent distinct message texts within the window. */
export async function recentAuthoredMessages(
  db: Database,
  serverMemberId: string,
  windowDays: number,
  limit: number = DUPLICATE_SCAN_LIMIT,
): Promise<AuthoredMessageRow[]> {
  const since = new Date(Date.now() - windowDays * 86_400_000);
  // DISTINCT ON keeps the newest row per content hash; the outer query then
  // orders those by recency and takes the newest `limit` distinct texts.
  const rows = (await db.execute(sql`
    select id, content, at from (
      select distinct on (content_hash)
             message_discord_id as id,
             content,
             scored_at as at
        from contributions
       where server_member_id = ${serverMemberId}
         and voided = false
         and content is not null
         and scored_at >= ${since.toISOString()}::timestamptz
       order by content_hash, scored_at desc
    ) distinct_texts
    order by at desc
    limit ${limit}
  `)) as unknown as { id: string; content: string | null; at: string | Date }[];
  return rows
    .filter((r): r is { id: string; content: string; at: string | Date } => r.content !== null)
    // Raw SQL returns timestamps as strings; the detector does date arithmetic
    // on these, and `new Date(aDate)` is a safe no-op for the already-parsed case.
    .map((r) => ({ id: r.id, content: r.content, at: new Date(r.at) }));
}

/** Void a single contribution by its message id (e.g. a detected duplicate). */
export async function voidContributionByMessage(
  db: Database,
  messageDiscordId: string,
): Promise<void> {
  await db
    .update(contributions)
    .set({ voided: true })
    .where(eq(contributions.messageDiscordId, messageDiscordId));
}

// ─── Channel flooding ──────────────────────────────────────────

/** Count of a member's contributions in a channel over the trailing 24h. */
export async function channelMessageCount24h(
  db: Database,
  serverMemberId: string,
  channelDiscordId: string,
  now: Date = new Date(),
): Promise<number> {
  const since = new Date(now.getTime() - 86_400_000);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(contributions)
    .where(
      and(
        eq(contributions.serverMemberId, serverMemberId),
        eq(contributions.channelDiscordId, channelDiscordId),
        gte(contributions.scoredAt, since),
      ),
    );
  return row?.n ?? 0;
}

// ─── Spam burst ────────────────────────────────────────────────

export interface BurstMessageRow {
  at: Date;
  length: number;
  channelType: ChannelType;
}

/**
 * A member's recent messages in one channel (for spam-burst detection),
 * shaped for `detectSpamBurst`. Message length comes from stored features.
 */
export async function recentChannelMessages(
  db: Database,
  serverMemberId: string,
  channelDiscordId: string,
  sinceMinutes: number,
): Promise<BurstMessageRow[]> {
  const since = new Date(Date.now() - sinceMinutes * 60_000);
  const rows = await db
    .select({
      features: contributions.features,
      channelType: contributions.channelType,
      at: contributions.scoredAt,
    })
    .from(contributions)
    .where(
      and(
        eq(contributions.serverMemberId, serverMemberId),
        eq(contributions.channelDiscordId, channelDiscordId),
        gte(contributions.scoredAt, since),
      ),
    );
  return rows.map((r) => ({
    at: r.at,
    length: (r.features as ContributionFeatures)?.length ?? 0,
    channelType: r.channelType,
  }));
}

// ─── Thread engagement ─────────────────────────────────────────

interface ThreadFeatures {
  threadReplies?: number;
  distinctRepliers?: number;
  /** Server-member ids who have replied (internal accumulator). */
  replierIds?: string[];
  [k: string]: unknown;
}

/**
 * Record a reply in a thread against its starter contribution: increments the
 * reply count and the distinct-replier set (the starter author's own replies
 * don't count). Returns the starter author's server-member id to recompute, or
 * null if the starter message isn't a tracked contribution.
 */
export async function bumpThreadEngagement(
  db: Database,
  threadStarterMessageId: string,
  replierServerMemberId: string,
): Promise<string | null> {
  const [c] = await db
    .select({
      id: contributions.id,
      authorId: contributions.serverMemberId,
      features: contributions.features,
    })
    .from(contributions)
    .where(eq(contributions.messageDiscordId, threadStarterMessageId))
    .limit(1);
  if (!c) return null;

  const f = (c.features ?? {}) as ThreadFeatures;
  const repliers = new Set(f.replierIds ?? []);
  if (replierServerMemberId !== c.authorId) repliers.add(replierServerMemberId);

  const updated: ThreadFeatures = {
    ...f,
    threadReplies: (f.threadReplies ?? 0) + 1,
    distinctRepliers: repliers.size,
    replierIds: [...repliers],
    // Feeds Impact longevity (see recompute). The author's own replies don't count.
    ...(replierServerMemberId !== c.authorId ? { lastEngagedAt: new Date().toISOString() } : {}),
  };
  await db.update(contributions).set({ features: updated }).where(eq(contributions.id, c.id));
  return c.authorId;
}
