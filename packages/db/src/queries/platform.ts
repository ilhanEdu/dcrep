/**
 * Platform + crypto-billing queries: crypto invoices, promo codes/redemptions,
 * server blocklist, and the platform-admin server listing. Plan grants reuse
 * `upsertSubscription` (which keeps servers.plan in sync) from ./web.
 */

import { and, desc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Plan } from '@dcrep/shared';
import type { Database, Executor } from '../client';
import { extendSubscription } from './web';
import {
  cryptoInvoices,
  members,
  promoCodes,
  promoRedemptions,
  serverMembers,
  servers,
  subscriptions,
  waitlist,
} from '../schema/index';
import type {
  CryptoInvoice,
  NewCryptoInvoice,
  NewPromoCode,
  NewWaitlistEntry,
  PromoCode,
  WaitlistEntry,
} from '../schema/index';

// ─── Crypto invoices ─────────────────────────────────────────

export async function createCryptoInvoice(
  db: Database,
  input: NewCryptoInvoice,
): Promise<CryptoInvoice> {
  const [row] = await db.insert(cryptoInvoices).values(input).returning();
  return row!;
}

/** Expected amounts of still-payable (pending, unexpired) invoices on a chain+token,
 *  so a new invoice can pick a non-colliding unique amount. */
export async function pendingInvoiceAmounts(
  db: Database,
  chain: string,
  token: string,
  /** Also reserve amounts of invoices that expired within this window — they
   * can still be verified (payment grace), so their amounts must stay unique. */
  graceMs = 0,
): Promise<string[]> {
  const rows = await db
    .select({ amt: cryptoInvoices.expectedTokenAmount })
    .from(cryptoInvoices)
    .where(
      and(
        eq(cryptoInvoices.chain, chain as never),
        eq(cryptoInvoices.token, token),
        eq(cryptoInvoices.status, 'pending'),
        gt(cryptoInvoices.expiresAt, new Date(Date.now() - graceMs)),
      ),
    );
  return rows.map((r) => r.amt);
}

export async function getCryptoInvoice(db: Database, id: string): Promise<CryptoInvoice | null> {
  const [row] = await db.select().from(cryptoInvoices).where(eq(cryptoInvoices.id, id)).limit(1);
  return row ?? null;
}

/** True if a tx hash has already been used to settle any invoice. */
export async function txHashUsed(db: Database, txHash: string): Promise<boolean> {
  const [row] = await db
    .select({ id: cryptoInvoices.id })
    .from(cryptoInvoices)
    .where(and(eq(cryptoInvoices.txHash, txHash), eq(cryptoInvoices.status, 'paid')))
    .limit(1);
  return Boolean(row);
}

/**
 * Settle an invoice — the serialization point of the payment flow. The
 * `status != 'paid'` guard means exactly one concurrent verify call wins
 * (returns true) and grants the plan; the tx_hash UNIQUE constraint prevents
 * the same hash from settling a different invoice.
 */
export async function markInvoicePaid(
  db: Executor,
  id: string,
  txHash: string,
  payerAddress?: string | null,
): Promise<boolean> {
  const rows = await db
    .update(cryptoInvoices)
    .set({ status: 'paid', txHash, payerAddress: payerAddress ?? null, paidAt: new Date() })
    .where(and(eq(cryptoInvoices.id, id), sql`${cryptoInvoices.status} != 'paid'`))
    .returning({ id: cryptoInvoices.id });
  return rows.length > 0;
}

export interface SettlementResult {
  /** False when another concurrent verify already settled this invoice. */
  settled: boolean;
  currentPeriodEnd: Date | null;
}

/**
 * Settle a verified payment: mark the invoice paid, extend the subscription,
 * and record any promo redemption — **atomically**.
 *
 * These were previously three sequential statements. A failure after the first
 * left the invoice marked paid and its tx hash consumed by the UNIQUE
 * constraint, while the customer got no access and could never retry: the
 * verify endpoint short-circuits on `status === 'paid'`. For a non-custodial
 * flow that means real, unrecoverable stablecoin loss. One transaction makes
 * the whole grant roll back with the settlement.
 */
export async function settleCryptoInvoice(
  db: Database,
  input: {
    invoiceId: string;
    serverId: string;
    plan: Plan;
    periodDays: number;
    txHash: string;
    payerAddress?: string | null;
    promoCodeId?: string | null;
    discordUserId: string;
  },
): Promise<SettlementResult> {
  return db.transaction(async (tx) => {
    const settled = await markInvoicePaid(tx, input.invoiceId, input.txHash, input.payerAddress);
    if (!settled) return { settled: false, currentPeriodEnd: null };

    const currentPeriodEnd = await extendSubscription(
      tx,
      input.serverId,
      input.plan,
      input.periodDays,
    );

    if (input.promoCodeId) {
      await recordPromoRedemption(tx, {
        promoId: input.promoCodeId,
        serverId: input.serverId,
        discordUserId: input.discordUserId,
        invoiceId: input.invoiceId,
      });
    }

    return { settled: true, currentPeriodEnd };
  });
}

export async function deleteCryptoInvoice(db: Database, id: string): Promise<void> {
  await db.delete(cryptoInvoices).where(eq(cryptoInvoices.id, id));
}

export async function listCryptoInvoices(
  db: Database,
  opts: { serverId?: string; limit?: number } = {},
): Promise<CryptoInvoice[]> {
  const where = opts.serverId ? eq(cryptoInvoices.serverId, opts.serverId) : undefined;
  return db
    .select()
    .from(cryptoInvoices)
    .where(where)
    .orderBy(desc(cryptoInvoices.createdAt))
    .limit(opts.limit ?? 100);
}

// ─── Promo codes ─────────────────────────────────────────────

export async function getPromoByCode(db: Database, code: string): Promise<PromoCode | null> {
  const [row] = await db
    .select()
    .from(promoCodes)
    .where(eq(promoCodes.code, code.trim().toUpperCase()))
    .limit(1);
  return row ?? null;
}

export async function countUserPromoRedemptions(
  db: Database,
  promoId: string,
  discordUserId: string,
): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(promoRedemptions)
    .where(
      and(eq(promoRedemptions.promoId, promoId), eq(promoRedemptions.discordUserId, discordUserId)),
    );
  return row?.n ?? 0;
}

/**
 * Atomically claim one redemption slot on a promo code.
 *
 * The cap used to be checked at invoice *creation* and incremented at
 * *settlement*, so a user could create N invoices under a one-use code before
 * paying any of them and have every one honoured. The conditional UPDATE makes
 * the increment itself the check: only as many callers succeed as there are
 * slots, whatever the concurrency.
 *
 * Returns false when the code is exhausted or inactive.
 */
export async function claimPromoRedemption(db: Executor, promoId: string): Promise<boolean> {
  const rows = await db
    .update(promoCodes)
    .set({ redemptionCount: sql`${promoCodes.redemptionCount} + 1` })
    .where(
      and(
        eq(promoCodes.id, promoId),
        eq(promoCodes.active, true),
        sql`(${promoCodes.maxRedemptions} is null or ${promoCodes.redemptionCount} < ${promoCodes.maxRedemptions})`,
      ),
    )
    .returning({ id: promoCodes.id });
  return rows.length > 0;
}

/** Give a claimed redemption slot back when the surrounding work fails. */
export async function releasePromoRedemption(db: Executor, promoId: string): Promise<void> {
  await db
    .update(promoCodes)
    .set({ redemptionCount: sql`greatest(${promoCodes.redemptionCount} - 1, 0)` })
    .where(eq(promoCodes.id, promoId));
}

/**
 * Write the redemption audit row. Does NOT touch `redemptionCount` — the slot
 * is claimed up front by `claimPromoRedemption`, at the moment the discounted
 * price is locked into an invoice. Incrementing here as well would double-count
 * every redemption.
 */
export async function recordPromoRedemption(
  db: Executor,
  input: { promoId: string; serverId: string | null; discordUserId: string; invoiceId: string | null },
): Promise<void> {
  await db.insert(promoRedemptions).values(input);
}

export interface ReconciliationFinding {
  invoiceId: string;
  serverId: string;
  plan: Plan;
  periodDays: number;
  amountUsdCents: number;
  paidAt: Date | null;
  reason: 'no_subscription' | 'period_too_short';
}

/**
 * Find paid invoices whose access was never actually granted.
 *
 * Settlement is transactional now, so this should always come back empty — that
 * is the point. It is the safety net that catches the class of bug where money
 * arrives and entitlement doesn't: a partial write from before the transaction
 * existed, a manual DB edit, or a future regression. Silence here is the signal
 * that the payment path is honest.
 *
 * Read-only by design. Granting access automatically from a background job
 * would paper over the underlying bug; an operator should see these and decide.
 */
export async function findUnreconciledPayments(
  db: Database,
  opts: { sinceMs?: number; limit?: number } = {},
): Promise<ReconciliationFinding[]> {
  const since = new Date(Date.now() - (opts.sinceMs ?? 30 * 24 * 60 * 60 * 1000));

  const rows = await db
    .select({
      invoiceId: cryptoInvoices.id,
      serverId: cryptoInvoices.serverId,
      plan: cryptoInvoices.plan,
      periodDays: cryptoInvoices.periodDays,
      amountUsdCents: cryptoInvoices.amountUsdCents,
      paidAt: cryptoInvoices.paidAt,
      subPlan: subscriptions.plan,
      subPeriodEnd: subscriptions.currentPeriodEnd,
    })
    .from(cryptoInvoices)
    .leftJoin(subscriptions, eq(subscriptions.serverId, cryptoInvoices.serverId))
    .where(and(eq(cryptoInvoices.status, 'paid'), gt(cryptoInvoices.paidAt, since)))
    .orderBy(desc(cryptoInvoices.paidAt))
    .limit(opts.limit ?? 500);

  const findings: ReconciliationFinding[] = [];
  for (const r of rows) {
    const base = {
      invoiceId: r.invoiceId,
      serverId: r.serverId,
      plan: r.plan,
      periodDays: r.periodDays,
      amountUsdCents: r.amountUsdCents,
      paidAt: r.paidAt,
    };

    // Paid, but the server has no subscription row at all.
    if (!r.subPeriodEnd) {
      findings.push({ ...base, reason: 'no_subscription' });
      continue;
    }
    // Paid, but the granted period ends before the purchased period could have.
    // One day of slack absorbs clock skew and same-day stacking.
    const paidAt = r.paidAt?.getTime() ?? 0;
    const expectedEnd = paidAt + (r.periodDays - 1) * 24 * 60 * 60 * 1000;
    if (paidAt > 0 && r.subPeriodEnd.getTime() < expectedEnd) {
      findings.push({ ...base, reason: 'period_too_short' });
    }
  }
  return findings;
}

/**
 * Return promo slots held by invoices that expired without ever being paid.
 * Without this, an abandoned checkout would burn a redemption permanently.
 */
export async function releaseExpiredPromoHolds(db: Database, graceMs = 0): Promise<number> {
  const cutoff = new Date(Date.now() - graceMs);
  const stale = await db
    .select({ id: cryptoInvoices.id, promoCodeId: cryptoInvoices.promoCodeId })
    .from(cryptoInvoices)
    .where(
      and(
        eq(cryptoInvoices.status, 'pending'),
        isNotNull(cryptoInvoices.promoCodeId),
        sql`${cryptoInvoices.expiresAt} < ${cutoff}`,
      ),
    )
    .limit(500);

  let released = 0;
  for (const row of stale) {
    if (!row.promoCodeId) continue;
    await db.transaction(async (tx) => {
      // Re-check status inside the transaction so a payment landing right now
      // isn't stripped of the discount it already paid for.
      const marked = await tx
        .update(cryptoInvoices)
        .set({ status: 'expired' })
        .where(and(eq(cryptoInvoices.id, row.id), eq(cryptoInvoices.status, 'pending')))
        .returning({ id: cryptoInvoices.id });
      if (marked.length === 0) return;
      await releasePromoRedemption(tx, row.promoCodeId!);
      released++;
    });
  }
  return released;
}

export async function createPromoCode(db: Database, input: NewPromoCode): Promise<PromoCode> {
  const [row] = await db
    .insert(promoCodes)
    .values({ ...input, code: input.code.trim().toUpperCase() })
    .returning();
  return row!;
}

export async function listPromoCodes(db: Database): Promise<PromoCode[]> {
  return db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));
}

export async function setPromoActive(db: Database, id: string, active: boolean): Promise<void> {
  await db.update(promoCodes).set({ active }).where(eq(promoCodes.id, id));
}

export async function deletePromoCode(db: Database, id: string): Promise<void> {
  await db.delete(promoCodes).where(eq(promoCodes.id, id));
}

// ─── Server blocklist ────────────────────────────────────────

export async function blockServer(
  db: Database,
  serverId: string,
  reason: string | null,
): Promise<void> {
  await db
    .update(servers)
    .set({ blockedAt: new Date(), blockReason: reason })
    .where(eq(servers.id, serverId));
}

export async function unblockServer(db: Database, serverId: string): Promise<void> {
  await db.update(servers).set({ blockedAt: null, blockReason: null }).where(eq(servers.id, serverId));
}

// ─── Waitlist approval (closed-beta gate) ────────────────────
// Stored in the existing servers.config jsonb so no schema migration is needed.

export async function setServerWaitlistApproved(
  db: Database,
  serverId: string,
  approved: boolean,
): Promise<void> {
  const [row] = await db
    .select({ config: servers.config })
    .from(servers)
    .where(eq(servers.id, serverId))
    .limit(1);
  if (!row) return;
  const config = { ...((row.config as Record<string, unknown>) ?? {}) };
  if (approved) config.waitlistApproved = true;
  else delete config.waitlistApproved;
  await db.update(servers).set({ config }).where(eq(servers.id, serverId));
}

// ─── Waitlist signups (closed-beta) ──────────────────────────

export type WaitlistStatus = 'pending' | 'contacted' | 'approved' | 'declined';

export async function createWaitlistEntry(
  db: Database,
  input: NewWaitlistEntry,
): Promise<WaitlistEntry> {
  const [row] = await db.insert(waitlist).values(input).returning();
  return row!;
}

export async function listWaitlistEntries(db: Database): Promise<WaitlistEntry[]> {
  return db.select().from(waitlist).orderBy(desc(waitlist.createdAt));
}

export async function setWaitlistStatus(
  db: Database,
  id: string,
  status: WaitlistStatus,
): Promise<void> {
  await db.update(waitlist).set({ status }).where(eq(waitlist.id, id));
}

export async function deleteWaitlistEntry(db: Database, id: string): Promise<void> {
  await db.delete(waitlist).where(eq(waitlist.id, id));
}

/** Bot-side check by Discord guild id. */
export async function isGuildBlocked(
  db: Database,
  discordGuildId: string,
): Promise<{ blocked: boolean; reason: string | null }> {
  const [row] = await db
    .select({ blockedAt: servers.blockedAt, blockReason: servers.blockReason })
    .from(servers)
    .where(eq(servers.discordGuildId, discordGuildId))
    .limit(1);
  return { blocked: Boolean(row?.blockedAt), reason: row?.blockReason ?? null };
}

export async function listBlockedServers(db: Database) {
  return db
    .select()
    .from(servers)
    .where(isNotNull(servers.blockedAt))
    .orderBy(desc(servers.blockedAt));
}

// ─── Platform admin server listing ───────────────────────────

export interface AdminServerRow {
  id: string;
  discordGuildId: string;
  name: string;
  ownerDiscordId: string;
  plan: Plan;
  status: string | null;
  currentPeriodEnd: Date | null;
  blockedAt: Date | null;
  blockReason: string | null;
  waitlistApproved: boolean;
  createdAt: Date;
}

export async function listAllServers(db: Database): Promise<AdminServerRow[]> {
  const rows = await db
    .select({
      id: servers.id,
      discordGuildId: servers.discordGuildId,
      name: servers.name,
      ownerDiscordId: servers.ownerDiscordId,
      plan: servers.plan,
      status: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      blockedAt: servers.blockedAt,
      blockReason: servers.blockReason,
      config: servers.config,
      createdAt: servers.createdAt,
    })
    .from(servers)
    .leftJoin(subscriptions, eq(subscriptions.serverId, servers.id))
    .orderBy(desc(servers.createdAt));
  return rows.map((r) => {
    const { config, ...rest } = r;
    return {
      ...rest,
      waitlistApproved: (config as Record<string, unknown> | null)?.waitlistApproved === true,
    };
  }) as AdminServerRow[];
}

/** Tracked-member count for a server (for plan member-cap checks). */
export async function serverMemberCount(db: Database, serverId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(serverMembers)
    .where(eq(serverMembers.serverId, serverId));
  return row?.n ?? 0;
}

/** Servers a user is tracked in, with each server's current plan (for pricing CTAs). */
export async function userServersWithPlan(
  db: Database,
  discordUserId: string,
): Promise<{ id: string; name: string; plan: Plan }[]> {
  const rows = await db
    .select({ id: servers.id, name: servers.name, plan: servers.plan })
    .from(serverMembers)
    .innerJoin(members, eq(serverMembers.memberId, members.id))
    .innerJoin(servers, eq(serverMembers.serverId, servers.id))
    .where(eq(members.discordUserId, discordUserId))
    .orderBy(desc(servers.createdAt));
  return rows as { id: string; name: string; plan: Plan }[];
}

// ─── Platform analytics snapshot ─────────────────────────────

export interface PlatformStats {
  servers: { total: number; approved: number; setupComplete: number; blocked: number; new7d: number };
  plans: { free: number; community: number; pro: number; enterprise: number };
  members: { memberships: number; unique: number };
  revenue: { totalUsd: number; last30dUsd: number; paidInvoices: number; pendingInvoices: number };
  waitlist: { total: number; pending: number; new7d: number };
}

const num = (v: unknown): number => Number(v ?? 0) || 0;

/** One-shot platform-wide analytics for admin alerts + the /admin overview. */
export async function getPlatformStats(db: Database): Promise<PlatformStats> {
  const srv = (await db.execute(sql`
    SELECT
      count(*) AS total,
      count(*) FILTER (WHERE (config->>'waitlistApproved') = 'true') AS approved,
      count(*) FILTER (WHERE setup_complete) AS setup_complete,
      count(*) FILTER (WHERE blocked_at IS NOT NULL) AS blocked,
      count(*) FILTER (WHERE created_at > now() - interval '7 days') AS new_7d,
      count(*) FILTER (WHERE plan = 'free') AS free,
      count(*) FILTER (WHERE plan = 'community') AS community,
      count(*) FILTER (WHERE plan = 'pro') AS pro,
      count(*) FILTER (WHERE plan = 'enterprise') AS enterprise
    FROM servers
  `)) as unknown as Record<string, unknown>[];

  const mem = (await db.execute(sql`
    SELECT count(*) AS memberships, count(DISTINCT member_id) AS unique_members
    FROM server_members
  `)) as unknown as Record<string, unknown>[];

  const inv = (await db.execute(sql`
    SELECT
      coalesce(sum(amount_usd_cents) FILTER (WHERE status = 'paid'), 0) AS revenue_cents,
      coalesce(sum(amount_usd_cents) FILTER (WHERE status = 'paid' AND paid_at > now() - interval '30 days'), 0) AS revenue_30d_cents,
      count(*) FILTER (WHERE status = 'paid') AS paid_count,
      count(*) FILTER (WHERE status = 'pending') AS pending_count
    FROM crypto_invoices
  `)) as unknown as Record<string, unknown>[];

  const wl = (await db.execute(sql`
    SELECT
      count(*) AS total,
      count(*) FILTER (WHERE status = 'pending') AS pending,
      count(*) FILTER (WHERE created_at > now() - interval '7 days') AS new_7d
    FROM waitlist
  `)) as unknown as Record<string, unknown>[];

  const s = srv[0] ?? {};
  const m = mem[0] ?? {};
  const i = inv[0] ?? {};
  const w = wl[0] ?? {};

  return {
    servers: {
      total: num(s.total),
      approved: num(s.approved),
      setupComplete: num(s.setup_complete),
      blocked: num(s.blocked),
      new7d: num(s.new_7d),
    },
    plans: {
      free: num(s.free),
      community: num(s.community),
      pro: num(s.pro),
      enterprise: num(s.enterprise),
    },
    members: { memberships: num(m.memberships), unique: num(m.unique_members) },
    revenue: {
      totalUsd: num(i.revenue_cents) / 100,
      last30dUsd: num(i.revenue_30d_cents) / 100,
      paidInvoices: num(i.paid_count),
      pendingInvoices: num(i.pending_count),
    },
    waitlist: { total: num(w.total), pending: num(w.pending), new7d: num(w.new_7d) },
  };
}

/**
 * Servers whose paid plan has expired — read-only, for reporting.
 *
 * Do NOT use this to drive a downgrade. Acting on this list means writing to
 * rows that were checked earlier, and a customer who renews in that window has
 * the period they just paid for overwritten. Use
 * `downgradeExpiredPaidServers`, which re-checks the condition in the UPDATE
 * itself.
 */
export async function expiredPaidServers(db: Database): Promise<string[]> {
  const rows = await db
    .select({ serverId: subscriptions.serverId })
    .from(subscriptions)
    .where(
      and(
        sql`${subscriptions.plan} <> 'free'`,
        eq(subscriptions.status, 'active'),
        isNotNull(subscriptions.currentPeriodEnd),
        sql`${subscriptions.currentPeriodEnd} < now()`,
      ),
    );
  return rows.map((r) => r.serverId);
}

/**
 * Downgrade every expired paid plan to free, atomically.
 *
 * The expiry job used to list expired servers and then write `plan='free',
 * current_period_end=null` to each in a loop. That is a check-then-act race on
 * the one thing that must never lose one: a customer who renews *after* the
 * list is read but *before* their row is reached has their freshly-extended
 * period overwritten with null — money taken, access revoked, and no record
 * that it happened. The window is the whole duration of the loop, and it lands
 * on precisely the population most likely to be paying right now: people whose
 * plan just lapsed.
 *
 * Re-checking `current_period_end < now()` in the UPDATE's own WHERE clause
 * closes it — a renewal that lands first simply excludes the row from the
 * update. `servers.plan` is mirrored in the same transaction so the two can
 * never disagree.
 */
export async function downgradeExpiredPaidServers(db: Database): Promise<string[]> {
  return db.transaction(async (tx) => {
    const downgraded = await tx
      .update(subscriptions)
      .set({ plan: 'free', status: 'canceled' as never, currentPeriodEnd: null })
      .where(
        and(
          sql`${subscriptions.plan} <> 'free'`,
          eq(subscriptions.status, 'active'),
          isNotNull(subscriptions.currentPeriodEnd),
          sql`${subscriptions.currentPeriodEnd} < now()`,
        ),
      )
      .returning({ serverId: subscriptions.serverId });

    const ids = downgraded.map((r) => r.serverId);
    if (ids.length > 0) {
      await tx.update(servers).set({ plan: 'free' }).where(inArray(servers.id, ids));
    }
    return ids;
  });
}
