/**
 * Query + mutation helpers for the web app's dashboard, mod, and admin views.
 * Read helpers return plain view models; mutations are small and explicit so
 * Next.js server actions can call them directly.
 */

import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Plan, Tier } from '@dcrep/shared';
import type { Database, Executor } from '../client';
import {
  antiGamingFlags,
  auditLogs,
  channelConfigs,
  contributions,
  endorsements,
  members,
  notifications,
  reactions,
  scoreEvents,
  servers,
  serverMembers,
  subscriptions,
  tierConfigs,
} from '../schema/index';
import type { AntiGamingFlag, AuditLog, ChannelConfig, ServerMember, TierConfig } from '../schema/index';

// ─── Membership resolution (auth) ──────────────────────────────

/** The caller's server-member row in a server, resolved by Discord user id. */
export async function resolveServerMemberForUser(
  db: Database,
  serverId: string,
  discordUserId: string,
): Promise<ServerMember | undefined> {
  const [row] = await db
    .select()
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(and(eq(serverMembers.serverId, serverId), eq(members.discordUserId, discordUserId)))
    .limit(1);
  return row?.server_members;
}

// ─── Member dashboard feed ─────────────────────────────────────

export interface FeedItem {
  messageDiscordId: string;
  channelDiscordId: string;
  channelType: string;
  type: string;
  qualityScore: number;
  snippet: string;
  voided: boolean;
  reactionCount: number;
  scoredAt: Date;
}

/** A member's recent contributions (last N days) for the dashboard feed. */
export async function getContributionFeed(
  db: Database,
  serverMemberId: string,
  days = 30,
  limit = 50,
): Promise<FeedItem[]> {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await db
    .select({
      messageDiscordId: contributions.messageDiscordId,
      channelDiscordId: contributions.channelDiscordId,
      channelType: contributions.channelType,
      type: contributions.type,
      qualityScore: contributions.qualityScore,
      content: contributions.content,
      voided: contributions.voided,
      scoredAt: contributions.scoredAt,
      reactionCount: sql<number>`count(${reactions.id})::int`,
    })
    .from(contributions)
    .leftJoin(reactions, eq(reactions.contributionId, contributions.id))
    .where(and(eq(contributions.serverMemberId, serverMemberId), gte(contributions.scoredAt, since)))
    .groupBy(
      contributions.id,
      contributions.messageDiscordId,
      contributions.channelDiscordId,
      contributions.channelType,
      contributions.type,
      contributions.qualityScore,
      contributions.content,
      contributions.voided,
      contributions.scoredAt,
    )
    .orderBy(desc(contributions.scoredAt))
    .limit(limit);
  return rows.map((r) => ({
    messageDiscordId: r.messageDiscordId,
    channelDiscordId: r.channelDiscordId,
    channelType: r.channelType,
    type: r.type,
    qualityScore: Math.round(r.qualityScore),
    snippet: (r.content ?? '').slice(0, 160),
    voided: r.voided,
    reactionCount: r.reactionCount,
    scoredAt: r.scoredAt,
  }));
}

export interface GivenEndorsement {
  to: string;
  toDiscordUserId: string;
  reason: string | null;
  createdAt: Date;
}

/** Endorsements a member has given out. */
export async function getGivenEndorsements(
  db: Database,
  serverMemberId: string,
  limit = 10,
): Promise<GivenEndorsement[]> {
  const rows = await db
    .select({
      to: members.username,
      toDiscordUserId: members.discordUserId,
      reason: endorsements.reason,
      createdAt: endorsements.createdAt,
    })
    .from(endorsements)
    .innerJoin(serverMembers, eq(endorsements.targetServerMemberId, serverMembers.id))
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(and(eq(endorsements.endorserServerMemberId, serverMemberId), eq(endorsements.voided, false)))
    .orderBy(desc(endorsements.createdAt))
    .limit(limit);
  return rows;
}

// ─── Settings mutations ────────────────────────────────────────

export async function setPrivacy(
  db: Database,
  serverMemberId: string,
  optedOut: boolean,
): Promise<void> {
  await db.update(serverMembers).set({ optedOut }).where(eq(serverMembers.id, serverMemberId));
}

export async function setVacation(
  db: Database,
  serverMemberId: string,
  vacationMode: boolean,
): Promise<void> {
  await db.update(serverMembers).set({ vacationMode }).where(eq(serverMembers.id, serverMemberId));
}

/** Flag a member's account for deletion; the cleanup worker purges later (§6.9). */
export async function setDeletionRequested(db: Database, discordUserId: string): Promise<void> {
  const [m] = await db
    .select({ id: members.id, globalData: members.globalData })
    .from(members)
    .where(eq(members.discordUserId, discordUserId))
    .limit(1);
  if (!m) return;
  const data = { ...(m.globalData as Record<string, unknown>), deletionRequestedAt: new Date().toISOString() };
  await db.update(members).set({ globalData: data }).where(eq(members.id, m.id));
}

/** Notification preferences live on the global member row (globalData JSON). */
export async function setNotificationPrefs(
  db: Database,
  discordUserId: string,
  prefs: Record<string, boolean>,
): Promise<void> {
  const [m] = await db
    .select({ id: members.id, globalData: members.globalData })
    .from(members)
    .where(eq(members.discordUserId, discordUserId))
    .limit(1);
  if (!m) return;
  const data = { ...(m.globalData as Record<string, unknown>), notificationPrefs: prefs };
  await db.update(members).set({ globalData: data }).where(eq(members.id, m.id));
}

// ─── Mod: flags ────────────────────────────────────────────────

export async function getFlags(
  db: Database,
  serverId: string,
  status?: 'pending' | 'confirmed' | 'dismissed',
): Promise<AntiGamingFlag[]> {
  const where = status
    ? and(eq(antiGamingFlags.serverId, serverId), eq(antiGamingFlags.status, status))
    : eq(antiGamingFlags.serverId, serverId);
  return db.select().from(antiGamingFlags).where(where).orderBy(desc(antiGamingFlags.createdAt)).limit(100);
}

export async function getFlagCounts(
  db: Database,
  serverId: string,
): Promise<{ pending: number; confirmed: number; dismissed: number }> {
  const rows = await db
    .select({ status: antiGamingFlags.status, n: sql<number>`count(*)::int` })
    .from(antiGamingFlags)
    .where(eq(antiGamingFlags.serverId, serverId))
    .groupBy(antiGamingFlags.status);
  const out = { pending: 0, confirmed: 0, dismissed: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

/**
 * Confirm or dismiss a flag; writes the reviewer + an audit-log entry.
 *
 * `serverId` scopes the UPDATE, not just the audit row: the caller is only
 * authorized for one server, so a flag id belonging to a different server must
 * not be writable. Returns false when nothing matched (wrong server, or the
 * flag no longer exists), and writes no audit entry in that case.
 */
export async function resolveFlag(
  db: Database,
  flagId: string,
  status: 'confirmed' | 'dismissed',
  reviewerServerMemberId: string | null,
  serverId: string,
): Promise<boolean> {
  const updated = await db
    .update(antiGamingFlags)
    .set({ status, reviewedBy: reviewerServerMemberId, reviewedAt: new Date() })
    .where(and(eq(antiGamingFlags.id, flagId), eq(antiGamingFlags.serverId, serverId)))
    .returning({ id: antiGamingFlags.id });
  if (updated.length === 0) return false;

  await db.insert(auditLogs).values({
    serverId,
    actorServerMemberId: reviewerServerMemberId,
    action: status === 'confirmed' ? 'flag_confirmed' : 'flag_dismissed',
    targetId: flagId,
    details: {},
  });
  return true;
}

// ─── Mod: member browser ───────────────────────────────────────

export interface MemberRow {
  serverMemberId: string;
  discordUserId: string;
  username: string;
  avatar: string | null;
  score: number;
  tier: Tier;
  optedOut: boolean;
  isMod: boolean;
  isAdmin: boolean;
  lastActive: Date;
}

export async function searchMembers(
  db: Database,
  serverId: string,
  query: string,
  limit = 50,
): Promise<MemberRow[]> {
  const base = and(eq(serverMembers.serverId, serverId));
  const where = query.trim()
    ? and(base, sql`${members.username} ilike ${'%' + query.trim() + '%'}`)
    : base;
  const rows = await db
    .select({
      serverMemberId: serverMembers.id,
      discordUserId: members.discordUserId,
      username: members.username,
      avatar: members.avatar,
      score: serverMembers.score,
      tier: serverMembers.tier,
      optedOut: serverMembers.optedOut,
      isMod: serverMembers.isMod,
      isAdmin: serverMembers.isAdmin,
      lastActive: serverMembers.lastActive,
    })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(where)
    .orderBy(desc(serverMembers.score))
    .limit(limit);
  return rows;
}

// ─── Admin: stats + score events ───────────────────────────────

export interface ServerStats {
  members: number;
  active7d: number;
  optedOut: number;
  avgScore: number;
  contributions30d: number;
  pendingFlags: number;
}

export async function getServerStats(db: Database, serverId: string): Promise<ServerStats> {
  const thirtyDays = new Date(Date.now() - 30 * 86_400_000);

  const [memberAgg] = await db
    .select({
      members: sql<number>`count(*)::int`,
      // Use SQL-side interval math: a raw JS Date interpolated into a sql`` template
      // isn't serialized by the driver and throws ("Received an instance of Date").
      active7d: sql<number>`count(*) filter (where ${serverMembers.lastActive} >= now() - interval '7 days')::int`,
      optedOut: sql<number>`count(*) filter (where ${serverMembers.optedOut})::int`,
      avgScore: sql<number>`coalesce(round(avg(${serverMembers.score})), 0)::int`,
    })
    .from(serverMembers)
    .where(eq(serverMembers.serverId, serverId));

  const [contribAgg] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(contributions)
    .innerJoin(serverMembers, eq(contributions.serverMemberId, serverMembers.id))
    .where(and(eq(serverMembers.serverId, serverId), gte(contributions.scoredAt, thirtyDays)));

  const [flagAgg] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(antiGamingFlags)
    .where(and(eq(antiGamingFlags.serverId, serverId), eq(antiGamingFlags.status, 'pending')));

  return {
    members: memberAgg?.members ?? 0,
    active7d: memberAgg?.active7d ?? 0,
    optedOut: memberAgg?.optedOut ?? 0,
    avgScore: memberAgg?.avgScore ?? 0,
    contributions30d: contribAgg?.n ?? 0,
    pendingFlags: flagAgg?.n ?? 0,
  };
}

export interface ScoreEventRow {
  username: string;
  discordUserId: string;
  component: string;
  delta: number;
  reason: string | null;
  createdAt: Date;
}

export async function getRecentScoreEvents(
  db: Database,
  serverId: string,
  limit = 25,
): Promise<ScoreEventRow[]> {
  const rows = await db
    .select({
      username: members.username,
      discordUserId: members.discordUserId,
      component: scoreEvents.component,
      delta: scoreEvents.delta,
      reason: scoreEvents.reason,
      createdAt: scoreEvents.createdAt,
    })
    .from(scoreEvents)
    .innerJoin(serverMembers, eq(scoreEvents.serverMemberId, serverMembers.id))
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(eq(serverMembers.serverId, serverId))
    .orderBy(desc(scoreEvents.createdAt))
    .limit(limit);
  return rows;
}

// ─── Admin: config ─────────────────────────────────────────────

export interface ServerConfigView {
  config: Record<string, unknown>;
  leaderboardPublic: boolean;
  setupComplete: boolean;
  channels: ChannelConfig[];
  tiers: TierConfig[];
}

export async function getServerConfig(db: Database, serverId: string): Promise<ServerConfigView | null> {
  const [server] = await db.select().from(servers).where(eq(servers.id, serverId)).limit(1);
  if (!server) return null;
  const channels = await db.select().from(channelConfigs).where(eq(channelConfigs.serverId, serverId));
  const tiers = await db
    .select()
    .from(tierConfigs)
    .where(eq(tierConfigs.serverId, serverId))
    .orderBy(tierConfigs.tierNumber);
  return {
    config: server.config as Record<string, unknown>,
    leaderboardPublic: server.leaderboardPublic,
    setupComplete: server.setupComplete,
    channels,
    tiers,
  };
}

/** A member's stored Discord avatar hash, looked up by their Discord user id. */
export async function getMemberAvatar(
  db: Database,
  discordUserId: string,
): Promise<{ avatar: string | null; username: string } | null> {
  const [row] = await db
    .select({ avatar: members.avatar, username: members.username })
    .from(members)
    .where(eq(members.discordUserId, discordUserId))
    .limit(1);
  return row ?? null;
}

/**
 * The admin-assigned type + optional weight override for a single channel.
 * Used by the bot's scoring path so setup-wizard channel config actually
 * takes effect (channel-type assignment, exclusion, per-channel multiplier).
 */
export async function getChannelConfig(
  db: Database,
  serverId: string,
  channelDiscordId: string,
): Promise<{ channelType: ChannelConfig['channelType']; customWeight: number | null } | null> {
  const [row] = await db
    .select({ channelType: channelConfigs.channelType, customWeight: channelConfigs.customWeight })
    .from(channelConfigs)
    .where(
      and(
        eq(channelConfigs.serverId, serverId),
        eq(channelConfigs.channelDiscordId, channelDiscordId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export interface SaveConfigInput {
  weights?: { Q: number; V: number; I: number; C: number };
  decayPerDay?: number;
  leaderboardPublic?: boolean;
  announcementChannelId?: string | null;
}

export async function saveServerConfig(
  db: Database,
  serverId: string,
  input: SaveConfigInput,
  actorServerMemberId: string | null,
): Promise<void> {
  const [server] = await db.select().from(servers).where(eq(servers.id, serverId)).limit(1);
  if (!server) return;
  const config = { ...(server.config as Record<string, unknown>) };
  if (input.weights) config.weights = input.weights;
  if (typeof input.decayPerDay === 'number') config.decayPerDay = input.decayPerDay;

  await db
    .update(servers)
    .set({
      config,
      ...(typeof input.leaderboardPublic === 'boolean' ? { leaderboardPublic: input.leaderboardPublic } : {}),
      ...(input.announcementChannelId !== undefined ? { announcementChannelId: input.announcementChannelId } : {}),
    })
    .where(eq(servers.id, serverId));

  await db.insert(auditLogs).values({
    serverId,
    actorServerMemberId,
    action: 'config_change',
    targetId: serverId,
    details: input as Record<string, unknown>,
  });
}

/** Upsert channel type assignments (setup wizard + admin config). */
export async function upsertChannelConfigs(
  db: Database,
  serverId: string,
  channels: { channelDiscordId: string; channelType: string; customWeight?: number | null }[],
): Promise<void> {
  for (const c of channels) {
    await db
      .insert(channelConfigs)
      .values({
        serverId,
        channelDiscordId: c.channelDiscordId,
        channelType: c.channelType as ChannelConfig['channelType'],
        customWeight: c.customWeight ?? null,
      })
      .onConflictDoUpdate({
        target: [channelConfigs.serverId, channelConfigs.channelDiscordId],
        set: { channelType: c.channelType as ChannelConfig['channelType'], customWeight: c.customWeight ?? null },
      });
  }
}

export async function upsertTierConfigs(
  db: Database,
  serverId: string,
  tiers: { tierNumber: number; minScore: number; discordRoleId?: string | null }[],
): Promise<void> {
  for (const t of tiers) {
    await db
      .insert(tierConfigs)
      .values({ serverId, tierNumber: t.tierNumber, minScore: t.minScore, discordRoleId: t.discordRoleId ?? null })
      .onConflictDoUpdate({
        target: [tierConfigs.serverId, tierConfigs.tierNumber],
        set: { minScore: t.minScore, discordRoleId: t.discordRoleId ?? null },
      });
  }
}

export async function completeSetup(db: Database, serverId: string): Promise<void> {
  await db.update(servers).set({ setupComplete: true }).where(eq(servers.id, serverId));
}

// ─── Admin: audit + billing + danger ───────────────────────────

export async function getAuditLog(db: Database, serverId: string, limit = 100): Promise<(AuditLog & { actor: string | null })[]> {
  const rows = await db
    .select({
      id: auditLogs.id,
      serverId: auditLogs.serverId,
      actorServerMemberId: auditLogs.actorServerMemberId,
      action: auditLogs.action,
      targetId: auditLogs.targetId,
      details: auditLogs.details,
      createdAt: auditLogs.createdAt,
      updatedAt: auditLogs.updatedAt,
      actor: members.username,
    })
    .from(auditLogs)
    .leftJoin(serverMembers, eq(auditLogs.actorServerMemberId, serverMembers.id))
    .leftJoin(members, eq(serverMembers.memberId, members.id))
    .where(eq(auditLogs.serverId, serverId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
  return rows as (AuditLog & { actor: string | null })[];
}

export async function getSubscription(db: Database, serverId: string): Promise<{ plan: Plan; status: string; currentPeriodEnd: Date | null }> {
  const [row] = await db.select().from(subscriptions).where(eq(subscriptions.serverId, serverId)).limit(1);
  const [server] = await db.select({ plan: servers.plan }).from(servers).where(eq(servers.id, serverId)).limit(1);
  return {
    plan: (row?.plan ?? server?.plan ?? 'free') as Plan,
    status: row?.status ?? 'active',
    currentPeriodEnd: row?.currentPeriodEnd ?? null,
  };
}

export interface UpsertSubscriptionInput {
  serverId: string;
  plan: Plan;
  status: string;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  currentPeriodEnd?: Date | null;
}

/** Upsert a server's subscription + keep servers.plan in sync (Stripe webhook).
 *  `undefined` fields are left untouched (a crypto payment must not wipe Stripe
 *  ids); explicit `null` clears them. */
export async function upsertSubscription(db: Database, input: UpsertSubscriptionInput): Promise<void> {
  const set: Partial<typeof subscriptions.$inferInsert> = {
    plan: input.plan,
    status: input.status as never,
  };
  if (input.stripeCustomerId !== undefined) set.stripeCustomerId = input.stripeCustomerId;
  if (input.stripeSubscriptionId !== undefined) set.stripeSubscriptionId = input.stripeSubscriptionId;
  if (input.currentPeriodEnd !== undefined) set.currentPeriodEnd = input.currentPeriodEnd;

  // Both writes or neither. `subscriptions.plan` is what `getEffectivePlan`
  // reads and `servers.plan` is what the dashboard shows, so a failure between
  // them leaves a server whose entitlement and displayed plan disagree — with
  // nothing to reconcile them back.
  await db.transaction(async (tx) => {
    await tx
      .insert(subscriptions)
      .values({
        serverId: input.serverId,
        plan: input.plan,
        status: input.status as never,
        stripeCustomerId: input.stripeCustomerId ?? null,
        stripeSubscriptionId: input.stripeSubscriptionId ?? null,
        currentPeriodEnd: input.currentPeriodEnd ?? null,
      })
      .onConflictDoUpdate({
        target: subscriptions.serverId,
        set,
      });
    await tx.update(servers).set({ plan: input.plan }).where(eq(servers.id, input.serverId));
  });
}

/**
 * Atomically extend a server's paid period by `periodDays`, stacking onto any
 * remaining time. The GREATEST + interval arithmetic runs inside the UPSERT,
 * so two concurrent payments can't read-then-overwrite each other's extension.
 * Returns the new period end.
 */
export async function extendSubscription(
  db: Executor,
  serverId: string,
  plan: Plan,
  periodDays: number,
): Promise<Date> {
  const rows = await db
    .insert(subscriptions)
    .values({
      serverId,
      plan,
      status: 'active' as never,
      currentPeriodEnd: sql`now() + make_interval(days => ${periodDays})` as unknown as Date,
    })
    .onConflictDoUpdate({
      target: subscriptions.serverId,
      set: {
        plan,
        status: 'active' as never,
        currentPeriodEnd: sql`greatest(coalesce(${subscriptions.currentPeriodEnd}, now()), now()) + make_interval(days => ${periodDays})`,
      },
    })
    .returning({ currentPeriodEnd: subscriptions.currentPeriodEnd });
  await db.update(servers).set({ plan }).where(eq(servers.id, serverId));
  return rows[0]?.currentPeriodEnd ?? new Date(Date.now() + periodDays * 86_400_000);
}

/**
 * A server's plan with real-time expiry applied — the single source of truth
 * for feature gating in both the web app and the bot. (Enforcement is still
 * controlled by the BILLING_ENABLED env flag at the call sites.)
 */
export async function getEffectivePlan(db: Database, serverId: string): Promise<Plan> {
  const sub = await getSubscription(db, serverId);
  const expired = sub.currentPeriodEnd ? sub.currentPeriodEnd.getTime() < Date.now() : false;
  return expired ? 'free' : sub.plan;
}

/** Find the server tied to a Stripe customer id (webhook events without metadata). */
export async function serverIdByStripeCustomer(db: Database, customerId: string): Promise<string | null> {
  const [row] = await db
    .select({ serverId: subscriptions.serverId })
    .from(subscriptions)
    .where(eq(subscriptions.stripeCustomerId, customerId))
    .limit(1);
  return row?.serverId ?? null;
}

// ─── Member role-flag sync (B11) ───────────────────────────────

export async function setMemberRoleFlags(
  db: Database,
  serverMemberId: string,
  flags: { isMod: boolean; isAdmin: boolean },
): Promise<void> {
  await db.update(serverMembers).set(flags).where(eq(serverMembers.id, serverMemberId));
}

// ─── First-interaction onboarding (B10) ────────────────────────

/** Server ids a user has already been onboarded into (stored on globalData). */
export async function getOnboardedServers(db: Database, discordUserId: string): Promise<string[]> {
  const [m] = await db
    .select({ globalData: members.globalData })
    .from(members)
    .where(eq(members.discordUserId, discordUserId))
    .limit(1);
  const data = (m?.globalData as Record<string, unknown>) ?? {};
  return Array.isArray(data.onboarded) ? (data.onboarded as string[]) : [];
}

export async function markOnboarded(db: Database, discordUserId: string, serverId: string): Promise<void> {
  const [m] = await db
    .select({ id: members.id, globalData: members.globalData })
    .from(members)
    .where(eq(members.discordUserId, discordUserId))
    .limit(1);
  if (!m) return;
  const data = (m.globalData as Record<string, unknown>) ?? {};
  const onboarded = new Set(Array.isArray(data.onboarded) ? (data.onboarded as string[]) : []);
  onboarded.add(serverId);
  await db.update(members).set({ globalData: { ...data, onboarded: [...onboarded] } }).where(eq(members.id, m.id));
}

// ─── Welcome + digest server lookups (B9 / B12) ────────────────

export interface AnnounceServer {
  id: string;
  discordGuildId: string;
  announcementChannelId: string;
}

/** Servers that finished setup but haven't had a welcome posted yet. */
export async function serversAwaitingWelcome(db: Database): Promise<AnnounceServer[]> {
  const rows = await db
    .select({ id: servers.id, discordGuildId: servers.discordGuildId, announcementChannelId: servers.announcementChannelId, config: servers.config })
    .from(servers)
    .where(eq(servers.setupComplete, true));
  return rows
    .filter((r) => r.announcementChannelId && !(r.config as Record<string, unknown>)?.welcomeSent)
    .map((r) => ({ id: r.id, discordGuildId: r.discordGuildId, announcementChannelId: r.announcementChannelId! }));
}

export async function markWelcomeSent(db: Database, serverId: string): Promise<void> {
  const [s] = await db.select({ config: servers.config }).from(servers).where(eq(servers.id, serverId)).limit(1);
  if (!s) return;
  await db.update(servers).set({ config: { ...(s.config as Record<string, unknown>), welcomeSent: true } }).where(eq(servers.id, serverId));
}

/**
 * Servers that finished setup but haven't had their 30-day history backfilled
 * yet (§6.5). Independent of the announcement channel.
 */
export async function serversAwaitingBackfill(
  db: Database,
): Promise<{ id: string; discordGuildId: string }[]> {
  const rows = await db
    .select({ id: servers.id, discordGuildId: servers.discordGuildId, config: servers.config, setupComplete: servers.setupComplete })
    .from(servers)
    .where(eq(servers.setupComplete, true));
  return rows
    .filter((r) => !(r.config as Record<string, unknown>)?.backfilled)
    .map((r) => ({ id: r.id, discordGuildId: r.discordGuildId }));
}

export async function markBackfilled(db: Database, serverId: string): Promise<void> {
  const [s] = await db.select({ config: servers.config }).from(servers).where(eq(servers.id, serverId)).limit(1);
  if (!s) return;
  await db.update(servers).set({ config: { ...(s.config as Record<string, unknown>), backfilled: true } }).where(eq(servers.id, serverId));
}

/** Servers with an announcement channel configured (weekly digest target). */
export async function serversWithAnnouncement(db: Database): Promise<AnnounceServer[]> {
  const rows = await db
    .select({ id: servers.id, discordGuildId: servers.discordGuildId, announcementChannelId: servers.announcementChannelId })
    .from(servers);
  return rows
    .filter((r) => r.announcementChannelId)
    .map((r) => ({ id: r.id, discordGuildId: r.discordGuildId, announcementChannelId: r.announcementChannelId! }));
}

// ─── Retention / cleanup (B8) ──────────────────────────────────

/** Null out stored message text older than the active window (storage + privacy). */
export async function anonymizeStaleContent(db: Database, olderThanDays: number): Promise<number> {
  // SQL-side interval math (olderThanDays is a number → safely bound). Interpolating
  // a JS Date into the sql`` template instead would throw at the driver.
  const rows = await db
    .update(contributions)
    .set({ content: null })
    .where(
      and(
        sql`${contributions.content} is not null`,
        sql`${contributions.scoredAt} < now() - ${olderThanDays} * interval '1 day'`,
      ),
    )
    .returning({ id: contributions.id });
  return rows.length;
}

/** Discord user ids whose deletion request has passed the grace period. */
export async function findExpiredDeletions(db: Database, graceDays: number): Promise<{ memberId: string; discordUserId: string }[]> {
  const rows = await db.select({ id: members.id, discordUserId: members.discordUserId, globalData: members.globalData }).from(members);
  const cutoff = Date.now() - graceDays * 86_400_000;
  return rows
    .filter((r) => {
      const at = (r.globalData as Record<string, unknown>)?.deletionRequestedAt;
      return typeof at === 'string' && new Date(at).getTime() <= cutoff;
    })
    .map((r) => ({ memberId: r.id, discordUserId: r.discordUserId }));
}

/** Permanently delete a member and all cascaded data. */
export async function purgeMember(db: Database, memberId: string): Promise<void> {
  await db.delete(members).where(eq(members.id, memberId));
}

// ─── Notifications producer (A3) ───────────────────────────────

export interface NotificationInput {
  serverMemberId: string;
  type: 'endorsement' | 'penalty' | 'tier_change' | 'appeal_update' | 'badge_earned' | 'flag_review';
  title: string;
  body?: string;
  data?: Record<string, unknown>;
}

/** Create an in-app notification (bell). Safe to call from bot events. */
export async function createNotification(db: Database, input: NotificationInput): Promise<void> {
  await db.insert(notifications).values({
    serverMemberId: input.serverMemberId,
    type: input.type,
    title: input.title,
    body: input.body ?? null,
    data: input.data ?? {},
  });
}

/** Count of tracked (non-opted-out) members — drives the "not enough data" gate (§16 #25). */
export async function trackedMemberCount(db: Database, serverId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(serverMembers)
    .where(and(eq(serverMembers.serverId, serverId), eq(serverMembers.optedOut, false)));
  return row?.n ?? 0;
}

/** Schedule a score reset 24h out (§16 #4) — executed by the cleanup worker. */
export async function scheduleScoreReset(db: Database, serverId: string, runAt: Date, actorServerMemberId: string | null): Promise<void> {
  const [s] = await db.select({ config: servers.config }).from(servers).where(eq(servers.id, serverId)).limit(1);
  if (!s) return;
  await db
    .update(servers)
    .set({ config: { ...(s.config as Record<string, unknown>), scoreResetScheduledAt: runAt.toISOString() } })
    .where(eq(servers.id, serverId));
  await db.insert(auditLogs).values({
    serverId,
    actorServerMemberId,
    action: 'score_reset',
    targetId: serverId,
    details: { scheduledAt: runAt.toISOString() },
  });
}

/** Servers whose scheduled reset is now due; returns their ids. */
export async function dueScoreResets(db: Database): Promise<string[]> {
  const rows = await db.select({ id: servers.id, config: servers.config }).from(servers);
  const now = Date.now();
  return rows
    .filter((r) => {
      const at = (r.config as Record<string, unknown>)?.scoreResetScheduledAt;
      return typeof at === 'string' && new Date(at).getTime() <= now;
    })
    .map((r) => r.id);
}

export async function clearScoreResetSchedule(db: Database, serverId: string): Promise<void> {
  const [s] = await db.select({ config: servers.config }).from(servers).where(eq(servers.id, serverId)).limit(1);
  if (!s) return;
  const cfg = { ...(s.config as Record<string, unknown>) };
  delete cfg.scoreResetScheduledAt;
  await db.update(servers).set({ config: cfg }).where(eq(servers.id, serverId));
}

/** Danger zone: reset all score history + scores for a server. */
export async function resetServerScores(db: Database, serverId: string, actorServerMemberId: string | null): Promise<void> {
  const ids = await db
    .select({ id: serverMembers.id })
    .from(serverMembers)
    .where(eq(serverMembers.serverId, serverId));
  const memberIds = ids.map((r) => r.id);
  if (memberIds.length > 0) {
    await db
      .update(serverMembers)
      .set({ score: 0, tier: 'observer' })
      .where(inArray(serverMembers.id, memberIds));
  }
  await db.insert(auditLogs).values({
    serverId,
    actorServerMemberId,
    action: 'score_reset',
    targetId: serverId,
    details: { members: memberIds.length },
  });
}

// ─── Notifications (bell) ──────────────────────────────────────

export async function getNotifications(db: Database, serverMemberIds: string[], limit = 20) {
  if (serverMemberIds.length === 0) return [];
  return db
    .select()
    .from(notifications)
    .where(inArray(notifications.serverMemberId, serverMemberIds))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function markNotificationsRead(db: Database, serverMemberIds: string[]): Promise<void> {
  if (serverMemberIds.length === 0) return;
  await db.update(notifications).set({ read: true }).where(inArray(notifications.serverMemberId, serverMemberIds));
}

/** All server-member ids for a Discord user (to aggregate notifications). */
export async function getServerMemberIdsForUser(db: Database, discordUserId: string): Promise<string[]> {
  const rows = await db
    .select({ id: serverMembers.id })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .where(eq(members.discordUserId, discordUserId));
  return rows.map((r) => r.id);
}

