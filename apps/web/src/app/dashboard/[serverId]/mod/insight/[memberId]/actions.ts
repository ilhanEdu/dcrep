'use server';

/**
 * AI member insight (§8) — mod-gated, on-demand analysis of one member from
 * their stored 30-day activity. Opted-out members are never analyzed. One
 * generation per member per day (repeat views read the stored report).
 */

import { revalidatePath } from 'next/cache';
import { PLAN_LIMITS } from '@dcrep/shared';
import {
  db,
  getContributionFeed,
  getEffectivePlan,
  getInsightSubject,
  getProfile,
  getServerBrain,
  latestMemberInsight,
  saveMemberInsight,
} from '@dcrep/db';
import {
  generateInsight,
  INSIGHT_SCHEMA,
  isProviderId,
  resolveCaller,
  resolveJudgeModel,
  type JudgeProviderConfig,
} from '@dcrep/ai-judge';
import { decryptCredential } from '@dcrep/shared/credentials';
import { requireMod } from '@/lib/session';
import { rateLimit } from '@/lib/rate-limit';

const REGEN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/**
 * The 24h per-member cooldown bounds repeat generations for one member, but not
 * the total: a mod could walk the whole member list and bill one LLM call per
 * member per day to the platform key. These cap the aggregate.
 */
const INSIGHTS_PER_MOD_PER_HOUR = 10;
const INSIGHTS_PER_SERVER_PER_DAY = 50;

export async function generateMemberInsight(
  serverId: string,
  serverMemberId: string,
): Promise<{ error?: string }> {
  const access = await requireMod(serverId);

  const [byMod, byServer] = await Promise.all([
    rateLimit(`insight:mod:${access.discordUserId}`, INSIGHTS_PER_MOD_PER_HOUR, 60 * 60_000, { onBackendFailure: 'closed' }),
    rateLimit(`insight:server:${access.server.id}`, INSIGHTS_PER_SERVER_PER_DAY, 24 * 60 * 60_000, { onBackendFailure: 'closed' }),
  ]);
  if (!byMod.ok || !byServer.ok) {
    return { error: 'Too many insights generated recently. Try again a little later.' };
  }

  // Plan gate (crypto billing): insights are a Pro feature when billing is on.
  if (process.env.BILLING_ENABLED === 'true') {
    const plan = await getEffectivePlan(db, access.server.id);
    if (!PLAN_LIMITS[plan]?.aiInsights)
      return { error: 'AI member insights are a Pro feature — upgrade in Admin → Billing.' };
  }

  const subject = await getInsightSubject(db, access.server.id, serverMemberId);
  if (!subject) return { error: 'Member not found in this server.' };
  if (subject.optedOut)
    return { error: 'This member has opted out of reputation features — no AI analysis is available.' };

  const existing = await latestMemberInsight(db, serverMemberId);
  if (existing && Date.now() - existing.createdAt.getTime() < REGEN_COOLDOWN_MS) {
    return { error: 'An insight was generated in the last 24 hours — showing that one.' };
  }

  // Provider: the server's BYOK config, else the platform key.
  const { brain } = await getServerBrain(db, access.server.id, 0);
  let config: JudgeProviderConfig | null = null;
  if (brain.aiProvider !== 'platform' && isProviderId(brain.aiProvider) && brain.aiModel) {
    const apiKey = brain.aiApiKeyEnc ? decryptCredential(brain.aiApiKeyEnc) : null;
    if (apiKey)
      config = { provider: brain.aiProvider, model: brain.aiModel, apiKey, baseUrl: brain.aiBaseUrl ?? undefined };
  }
  if (!config && process.env.ANTHROPIC_API_KEY) {
    config = { provider: 'anthropic', model: resolveJudgeModel(), apiKey: process.env.ANTHROPIC_API_KEY };
  }
  if (!config)
    return { error: 'No AI provider is configured. Set one up in Admin → AI Brain first.' };

  const [feed, profile] = await Promise.all([
    getContributionFeed(db, serverMemberId, 30, 60),
    getProfile(db, access.server.id, subject.discordUserId),
  ]);
  const latestHistory = profile?.history[profile.history.length - 1];

  let report;
  try {
    const caller = resolveCaller(config, { task: 'insight', insightSchema: INSIGHT_SCHEMA });
    report = await generateInsight(caller, {
      serverAbout: brain.about,
      username: subject.username,
      tier: subject.tier,
      score: subject.score,
      daysTracked: Math.max(1, Math.floor((Date.now() - subject.trackingStart.getTime()) / 86_400_000)),
      components: {
        q: latestHistory?.q ?? 0,
        v: latestHistory?.v ?? 0,
        i: latestHistory?.i ?? 0,
        c: latestHistory?.c ?? 0,
      },
      endorsements30d: subject.endorsements30d,
      penaltiesActive: subject.penaltiesActive,
      contributions: feed.map((f) => ({
        content: f.snippet ?? '',
        qualityScore: f.qualityScore,
        channelType: f.channelType,
        scoredAt: f.scoredAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('[insight] generation failed:', err);
    return { error: 'The AI provider could not be reached. Try again in a minute.' };
  }
  if (!report) return { error: 'The AI returned an unusable report. Try again.' };

  await saveMemberInsight(db, {
    serverMemberId,
    requestedBy: access.serverMemberId,
    report,
  });

  revalidatePath(`/dashboard/${serverId}/mod/insight/${serverMemberId}`);
  return {};
}
