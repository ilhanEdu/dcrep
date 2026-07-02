/**
 * AI-judge queries — server brains (per-server persistent judge memory),
 * teach-by-example rows, and the judgment cache / budget counter.
 */

import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import type { Database } from '../client';
import {
  aiScores,
  brainExamples,
  serverBrains,
  type AiScore,
  type BrainExample,
  type ServerBrain,
} from '../schema/ai';
import { contributions } from '../schema/contributions';
import { serverMembers } from '../schema/members';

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
}

/** Newest auto-harvested examples kept per server (manual ones are never pruned). */
const MAX_AUTO_EXAMPLES = 30;

/** Record a teach example and bump the brain version so future judgments see it. */
export async function addBrainExample(db: Database, input: AddBrainExampleInput): Promise<void> {
  const source = input.source ?? 'manual';
  await db.insert(brainExamples).values({
    serverId: input.serverId,
    contentExcerpt: input.contentExcerpt.slice(0, 500),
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
