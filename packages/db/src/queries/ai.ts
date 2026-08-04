/**
 * AI-judge queries — server brains (per-server persistent judge memory),
 * teach-by-example rows, and the judgment cache / budget counter.
 */

import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import type { Database } from '../client';
import {
  aiScores,
  brainExamples,
  memberInsights,
  serverBrains,
  type AiScore,
  type BrainExample,
  type MemberInsight,
  type ServerBrain,
} from '../schema/ai';
import { contributions } from '../schema/contributions';
import { members, serverMembers } from '../schema/members';
import { endorsements } from '../schema/endorsements';
import { penalties } from '../schema/penalties';

/** A brain + its teach examples, ready to build a judge prompt from. */
export interface BrainWithExamples {
  brain: ServerBrain;
  examples: BrainExample[];
}

const DEFAULT_BRAIN: Omit<ServerBrain, 'serverId' | 'createdAt' | 'updatedAt'> = {
  about: '',
  values: [],
  neverRewarded: '',
  knowledge: '',
  adoptedFrom: null,
  version: 1,
  aiProvider: 'platform',
  aiModel: null,
  aiBaseUrl: null,
  aiApiKeyEnc: null,
  blendEnabled: false,
};

/**
 * Load a server's brain (default brain if the admin never customized) plus
 * up to `maxExamples` teach examples, manual clicks first, newest first.
 */
export async function getServerBrain(
  db: Database,
  serverId: string,
  maxExamples = 20,
): Promise<BrainWithExamples> {
  const [brain] = await db
    .select()
    .from(serverBrains)
    .where(eq(serverBrains.serverId, serverId))
    .limit(1);

  const examples = await db
    .select()
    .from(brainExamples)
    .where(eq(brainExamples.serverId, serverId))
    .orderBy(
      // Manual (admin-clicked) examples always outrank auto-harvested ones.
      sql`case when ${brainExamples.source} = 'manual' then 0 else 1 end`,
      desc(brainExamples.createdAt),
    )
    .limit(maxExamples);

  return {
    brain: brain ?? ({ serverId, ...DEFAULT_BRAIN } as ServerBrain),
    examples,
  };
}

export interface UpsertBrainInput {
  about?: string;
  values?: string[];
  neverRewarded?: string;
  knowledge?: string;
  adoptedFrom?: string | null;
  aiProvider?: string;
  aiModel?: string | null;
  aiBaseUrl?: string | null;
  /** Already-encrypted key ("enc:v1:..."); null clears BYOK. */
  aiApiKeyEnc?: string | null;
}

/** Create/update a brain. Every edit bumps `version` (busts the score cache). */
export async function upsertServerBrain(
  db: Database,
  serverId: string,
  input: UpsertBrainInput,
): Promise<ServerBrain> {
  const set: Record<string, unknown> = { version: sql`${serverBrains.version} + 1` };
  if (input.about !== undefined) set.about = input.about;
  if (input.values !== undefined) set.values = input.values;
  if (input.neverRewarded !== undefined) set.neverRewarded = input.neverRewarded;
  if (input.knowledge !== undefined) set.knowledge = input.knowledge;
  if (input.adoptedFrom !== undefined) set.adoptedFrom = input.adoptedFrom;
  if (input.aiProvider !== undefined) set.aiProvider = input.aiProvider;
  if (input.aiModel !== undefined) set.aiModel = input.aiModel;
  if (input.aiBaseUrl !== undefined) set.aiBaseUrl = input.aiBaseUrl;
  if (input.aiApiKeyEnc !== undefined) set.aiApiKeyEnc = input.aiApiKeyEnc;

  const [row] = await db
    .insert(serverBrains)
    .values({
      serverId,
      about: input.about ?? '',
      values: input.values ?? [],
      neverRewarded: input.neverRewarded ?? '',
      knowledge: input.knowledge ?? '',
      adoptedFrom: input.adoptedFrom ?? null,
      aiProvider: input.aiProvider ?? 'platform',
      aiModel: input.aiModel ?? null,
      aiBaseUrl: input.aiBaseUrl ?? null,
      aiApiKeyEnc: input.aiApiKeyEnc ?? null,
    })
    .onConflictDoUpdate({ target: serverBrains.serverId, set })
    .returning();
  return row!;
}

export interface AddBrainExampleInput {
  serverId: string;
  contentExcerpt: string;
  verdict: 'great' | 'ok' | 'junk';
  adminNote?: string | null;
  source?: 'manual' | 'endorse' | 'flag';
  /** Hash of the original message (links the example to ai_scores for agreement). */
  contentHash?: string | null;
}

/** Newest auto-harvested examples kept per server (manual ones are never pruned). */
const MAX_AUTO_EXAMPLES = 30;

/** Record a teach example and bump the brain version so future judgments see it. */
export async function addBrainExample(db: Database, input: AddBrainExampleInput): Promise<void> {
  const source = input.source ?? 'manual';
  await db.insert(brainExamples).values({
    serverId: input.serverId,
    contentExcerpt: input.contentExcerpt.slice(0, 500),
    contentHash: input.contentHash ?? null,
    verdict: input.verdict,
    adminNote: input.adminNote ?? null,
    source,
  });
  if (source !== 'manual') {
    // Rotate auto-harvested examples so manual clicks always win the prompt.
    await db.execute(sql`
      delete from brain_examples
      where server_id = ${input.serverId} and source != 'manual'
        and id not in (
          select id from brain_examples
          where server_id = ${input.serverId} and source != 'manual'
          order by created_at desc limit ${MAX_AUTO_EXAMPLES}
        )
    `);
  }
  await db
    .insert(serverBrains)
    .values({ serverId: input.serverId })
    .onConflictDoUpdate({
      target: serverBrains.serverId,
      set: { version: sql`${serverBrains.version} + 1` },
    });
}

/** True if this exact excerpt is already a teach example (harvest dedup). */
export async function hasBrainExample(
  db: Database,
  serverId: string,
  contentExcerpt: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: brainExamples.id })
    .from(brainExamples)
    .where(
      and(
        eq(brainExamples.serverId, serverId),
        eq(brainExamples.contentExcerpt, contentExcerpt.slice(0, 500)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

// ─── Judgment cache / audit / budget ─────────────────────────

export async function getCachedAiScore(
  db: Database,
  serverId: string,
  contentHash: string,
  brainVersion: number,
  model: string,
): Promise<AiScore | null> {
  const [row] = await db
    .select()
    .from(aiScores)
    .where(
      and(
        eq(aiScores.serverId, serverId),
        eq(aiScores.contentHash, contentHash),
        eq(aiScores.brainVersion, brainVersion),
        eq(aiScores.model, model),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function saveAiScore(
  db: Database,
  input: {
    serverId: string;
    contentHash: string;
    brainVersion: number;
    score: number;
    reason: string;
    model: string;
  },
): Promise<void> {
  await db.insert(aiScores).values(input).onConflictDoNothing();
}

/** API judgments made this calendar month (cache hits don't insert → free). */
export async function monthlyAiJudgmentCount(db: Database, serverId: string): Promise<number> {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [row] = await db
    .select({ n: count() })
    .from(aiScores)
    .where(and(eq(aiScores.serverId, serverId), gte(aiScores.createdAt, monthStart)));
  return Number(row?.n ?? 0);
}

/**
 * Judgments across ALL servers this calendar month — the platform-wide spend
 * counter for the operator's own API key. The per-server count multiplies by
 * server count and so bounds nothing on its own.
 */
export async function platformMonthlyAiJudgmentCount(db: Database): Promise<number> {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [row] = await db
    .select({ n: count() })
    .from(aiScores)
    .where(gte(aiScores.createdAt, monthStart));
  return Number(row?.n ?? 0);
}

export interface RecentJudgment {
  contentHash: string;
  score: number;
  reason: string;
  model: string;
  createdAt: Date;
  /** Message text, if still within the content-retention window. */
  excerpt: string | null;
}

/** Recent judgments + message excerpts for the admin teach feed. */
export async function listRecentJudgments(
  db: Database,
  serverId: string,
  limit = 50,
): Promise<RecentJudgment[]> {
  const rows = await db
    .select({
      contentHash: aiScores.contentHash,
      score: aiScores.score,
      reason: aiScores.reason,
      model: aiScores.model,
      createdAt: aiScores.createdAt,
      excerpt: sql<string | null>`(
        select c.content from contributions c
        join server_members sm on sm.id = c.server_member_id
        where c.content_hash = ${aiScores.contentHash}
          and sm.server_id = ${aiScores.serverId}
        limit 1
      )`,
    })
    .from(aiScores)
    .where(eq(aiScores.serverId, serverId))
    .orderBy(desc(aiScores.createdAt))
    .limit(limit);
  return rows;
}

// ─── Eval gate + blend flip (§9) ─────────────────────────────

export interface AgreementStats {
  /** Manual examples that have a matching AI judgment. */
  compared: number;
  /** Of those, how many the AI agrees with (great→high, junk→low). */
  agreed: number;
}

/**
 * How often the AI's verdicts agree with the admin's manual teach clicks on
 * the SAME messages: 'great' should score ≥55, 'junk' should score ≤35
 * ('ok' examples don't count either way). This is the per-server eval gate.
 */
export async function brainAgreementStats(db: Database, serverId: string): Promise<AgreementStats> {
  const [row] = await db
    .select({
      compared: sql<number>`count(*)::int`,
      agreed: sql<number>`count(*) filter (
        where (${brainExamples.verdict} = 'great' and s.score >= 55)
           or (${brainExamples.verdict} = 'junk'  and s.score <= 35)
      )::int`,
    })
    .from(brainExamples)
    .innerJoin(
      sql`(select distinct on (content_hash) content_hash, score from ai_scores
           where server_id = ${serverId} order by content_hash, created_at desc) as s`,
      sql`s.content_hash = ${brainExamples.contentHash}`,
    )
    .where(
      and(
        eq(brainExamples.serverId, serverId),
        eq(brainExamples.source, 'manual'),
        sql`${brainExamples.contentHash} is not null`,
        sql`${brainExamples.verdict} != 'ok'`,
      ),
    );
  return { compared: Number(row?.compared ?? 0), agreed: Number(row?.agreed ?? 0) };
}

export async function setBlendEnabled(db: Database, serverId: string, enabled: boolean): Promise<void> {
  await db
    .insert(serverBrains)
    .values({ serverId, blendEnabled: enabled })
    .onConflictDoUpdate({ target: serverBrains.serverId, set: { blendEnabled: enabled } });
}

/**
 * Apply an AI-blended quality to the matching contribution(s) and return the
 * affected members for recompute. Only recent, unvoided rows are touched.
 */
export async function applyAiQuality(
  db: Database,
  serverId: string,
  contentHash: string,
  blendedQuality: number,
): Promise<string[]> {
  const rows = await db.execute(sql`
    update contributions c
    set quality_score = ${blendedQuality}
    from server_members sm
    where c.server_member_id = sm.id
      and sm.server_id = ${serverId}
      and c.content_hash = ${contentHash}
      and c.voided = false
      and c.scored_at > now() - interval '30 days'
    returning c.server_member_id
  `);
  const ids = (rows as unknown as { server_member_id: string }[]).map((r) => r.server_member_id);
  return [...new Set(ids)];
}

// ─── Member insights (§8) ────────────────────────────────────

/** Member + standing data needed to build an insight prompt. */
export async function getInsightSubject(db: Database, serverId: string, serverMemberId: string) {
  const [row] = await db
    .select({
      serverMemberId: serverMembers.id,
      serverId: serverMembers.serverId,
      username: members.username,
      discordUserId: members.discordUserId,
      avatar: members.avatar,
      tier: serverMembers.tier,
      score: serverMembers.score,
      optedOut: serverMembers.optedOut,
      trackingStart: serverMembers.trackingStart,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(and(eq(serverMembers.id, serverMemberId), eq(serverMembers.serverId, serverId)))
    .limit(1);
  if (!row) return null;

  const since = new Date(Date.now() - 30 * 86_400_000);
  const [[endorse], [pen]] = await Promise.all([
    db
      .select({ n: count() })
      .from(endorsements)
      .where(
        and(
          eq(endorsements.targetServerMemberId, serverMemberId),
          eq(endorsements.voided, false),
          gte(endorsements.createdAt, since),
        ),
      ),
    db
      .select({ n: count() })
      .from(penalties)
      .where(and(eq(penalties.serverMemberId, serverMemberId), eq(penalties.reversed, false))),
    ]);

  return {
    ...row,
    endorsements30d: Number(endorse?.n ?? 0),
    penaltiesActive: Number(pen?.n ?? 0),
  };
}

export async function saveMemberInsight(
  db: Database,
  input: { serverMemberId: string; requestedBy: string | null; report: unknown },
): Promise<MemberInsight> {
  const [row] = await db
    .insert(memberInsights)
    .values({
      serverMemberId: input.serverMemberId,
      requestedBy: input.requestedBy,
      report: input.report as Record<string, unknown>,
    })
    .returning();
  return row!;
}

export async function latestMemberInsight(
  db: Database,
  serverMemberId: string,
): Promise<MemberInsight | null> {
  const [row] = await db
    .select()
    .from(memberInsights)
    .where(eq(memberInsights.serverMemberId, serverMemberId))
    .orderBy(desc(memberInsights.createdAt))
    .limit(1);
  return row ?? null;
}

/** Server-side excerpt lookup for the teach action (never trust client text). */
export async function contributionExcerptByHash(
  db: Database,
  serverId: string,
  contentHash: string,
): Promise<string | null> {
  const [row] = await db
    .select({ content: contributions.content })
    .from(contributions)
    .innerJoin(serverMembers, eq(contributions.serverMemberId, serverMembers.id))
    .where(and(eq(contributions.contentHash, contentHash), eq(serverMembers.serverId, serverId)))
    .limit(1);
  return row?.content ?? null;
}
