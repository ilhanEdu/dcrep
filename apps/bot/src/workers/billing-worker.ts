/**
 * Billing-adjacent maintenance:
 *  - downgrade servers whose paid (crypto) plan has expired, and
 *  - enforce the platform blocklist by leaving any guild an admin has blocked.
 */

import { EmbedBuilder, type Client } from 'discord.js';
import { ALERT_COLORS, PLAN_LIMITS, sendAdminAlert } from '@dcrep/shared';
import {
  db,
  expiredPaidServers,
  findUnreconciledPayments,
  getSubscription,
  listBlockedServers,
  releaseExpiredPromoHolds,
  serverMemberCount,
  serversWithAnnouncement,
  upsertSubscription,
} from '@dcrep/db';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://dcrep.xyz';

/**
 * How long after an invoice expires its promo hold is released. Must exceed the
 * verify grace window, or an admin who paid near the TTL could have the discount
 * they already paid for reclaimed out from under them.
 */
const PROMO_RELEASE_GRACE_MS = 48 * 60 * 60 * 1000;

/** Downgrade expired paid plans back to free (crypto plans don't auto-renew). */
export async function runExpiryDowngrade(): Promise<string> {
  const ids = await expiredPaidServers(db);
  for (const serverId of ids) {
    await upsertSubscription(db, {
      serverId,
      plan: 'free',
      status: 'canceled',
      currentPeriodEnd: null,
    });
  }

  // Hand back redemption slots held by checkouts that were never completed.
  const released = await releaseExpiredPromoHolds(db, PROMO_RELEASE_GRACE_MS).catch((err) => {
    console.error('[billing] promo hold release failed:', err);
    return 0;
  });

  return `downgraded ${ids.length} expired plan(s); released ${released} promo hold(s)`;
}

/**
 * Payment reconciliation — verify every paid invoice actually granted access.
 *
 * Expected output is "0 discrepancies" forever. Anything else means money was
 * taken without entitlement, which is the one failure mode a non-custodial
 * crypto flow cannot undo on the customer's behalf, so it alerts loudly rather
 * than self-healing.
 */
export async function runPaymentReconciliation(): Promise<string> {
  const findings = await findUnreconciledPayments(db);
  if (findings.length === 0) return 'payments reconciled: 0 discrepancies';

  for (const f of findings) {
    console.error(
      `[billing] UNRECONCILED PAYMENT invoice=${f.invoiceId} server=${f.serverId} ` +
        `plan=${f.plan} $${(f.amountUsdCents / 100).toFixed(2)} reason=${f.reason}`,
    );
  }

  await sendAdminAlert({
    title: '🚨 Unreconciled payments',
    description:
      `${findings.length} paid invoice(s) did not grant the access they paid for. ` +
      'Each of these is a customer who sent funds and got nothing — grant manually and investigate.',
    color: ALERT_COLORS.danger,
    fields: findings.slice(0, 10).map((f) => ({
      name: `${f.plan} · $${(f.amountUsdCents / 100).toFixed(2)}`,
      value: `invoice \`${f.invoiceId.slice(0, 8)}\` · server \`${f.serverId.slice(0, 8)}\` · ${f.reason}`,
      inline: false,
    })),
  });

  return `payments reconciled: ${findings.length} DISCREPANCIES`;
}

/**
 * Soft member-cap nudge — when billing is enabled, post an upgrade prompt to the
 * announcement channel of servers over their plan's member limit. Called on the
 * weekly cadence so it's a gentle reminder, not spam. Scoring is never blocked.
 */
export async function runMemberCapNotices(client: Client): Promise<string> {
  if (process.env.BILLING_ENABLED !== 'true') return 'billing off; skipped';
  const targets = await serversWithAnnouncement(db);
  let posted = 0;
  for (const s of targets) {
    const sub = await getSubscription(db, s.id);
    const cap = PLAN_LIMITS[sub.plan]?.maxMembers ?? null;
    if (cap == null) continue; // unlimited plan
    const count = await serverMemberCount(db, s.id);
    if (count <= cap) continue;
    const embed = new EmbedBuilder()
      .setColor(0xe0913a)
      .setTitle('📈 Time to upgrade dcRep')
      .setDescription(
        `This server has **${count.toLocaleString()}** tracked members, above the **${sub.plan}** plan limit of **${cap.toLocaleString()}**.\n\n` +
          `Scoring still works — upgrade to stay within plan:\n${APP_URL}/dashboard/${s.id}/admin/billing`,
      );
    try {
      const channel = await client.channels.fetch(s.announcementChannelId);
      if (channel && channel.isTextBased() && 'send' in channel) {
        await channel.send({ embeds: [embed] });
        posted += 1;
      }
    } catch {
      /* missing access — skip */
    }
  }
  return `posted ${posted} cap notice(s)`;
}

/** Leave any guild that has been blocked for rule violations. */
export async function enforceBlocks(client: Client): Promise<string> {
  const blocked = await listBlockedServers(db);
  let left = 0;
  for (const s of blocked) {
    const guild = client.guilds.cache.get(s.discordGuildId);
    if (guild) {
      await guild.leave().catch(() => {});
      left += 1;
      console.log(`[block] left blocked guild ${guild.name} (${guild.id})`);
    }
  }
  return `enforced blocklist; left ${left}`;
}
