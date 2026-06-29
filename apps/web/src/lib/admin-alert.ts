/**
 * Web-side admin alerts. Each helper builds a rich Discord embed for a platform
 * event and attaches a live analytics snapshot, then posts it via the shared
 * webhook sender. All helpers swallow their own errors — alerting must never
 * break the action that triggered it.
 */

import { db, getPlatformStats, type PlatformStats } from '@dcrep/db';
import { sendAdminAlert, ALERT_COLORS, type AlertField } from '@dcrep/shared';

const usd = (n: number): string => `$${n.toFixed(2)}`;

/** Compact analytics snapshot appended to every event alert. */
function snapshotField(s: PlatformStats): AlertField {
  return {
    name: '📊 Platform snapshot',
    value: [
      `Servers **${s.servers.total}** · live **${s.servers.approved}** · set up **${s.servers.setupComplete}**`,
      `Members **${s.members.memberships}** (${s.members.unique} unique)`,
      `Revenue **${usd(s.revenue.totalUsd)}** (30d ${usd(s.revenue.last30dUsd)}) · ${s.revenue.paidInvoices} paid`,
      `Waitlist **${s.waitlist.total}** · pending **${s.waitlist.pending}**`,
    ].join('\n'),
    inline: false,
  };
}

async function safeStats(): Promise<PlatformStats | null> {
  try {
    return await getPlatformStats(db);
  } catch (err) {
    console.error('[admin-alert] stats failed:', err);
    return null;
  }
}

async function emit(alert: Parameters<typeof sendAdminAlert>[0], stats: PlatformStats | null) {
  if (stats) alert.fields = [...(alert.fields ?? []), snapshotField(stats)];
  await sendAdminAlert(alert);
}

export async function alertWaitlistSignup(e: {
  serverName: string;
  discord?: string | null;
  email?: string | null;
  note?: string | null;
}): Promise<void> {
  const stats = await safeStats();
  await emit(
    {
      title: '🆕 New waitlist signup',
      color: ALERT_COLORS.info,
      fields: [
        { name: 'Community', value: e.serverName },
        { name: 'Discord', value: e.discord || '—' },
        { name: 'Email', value: e.email || '—' },
        ...(e.note ? [{ name: 'Note', value: e.note, inline: false } as AlertField] : []),
      ],
      footer: 'Review in /admin → Waitlist',
    },
    stats,
  );
}

export async function alertPayment(e: {
  serverName: string;
  plan: string;
  amountUsd: number;
  chain: string;
  token: string;
}): Promise<void> {
  const stats = await safeStats();
  await emit(
    {
      title: '💰 Payment received',
      color: ALERT_COLORS.money,
      description: `**${e.serverName}** paid **${usd(e.amountUsd)}** for **${e.plan}**.`,
      fields: [
        { name: 'Plan', value: e.plan },
        { name: 'Amount', value: usd(e.amountUsd) },
        { name: 'Network', value: `${e.token} · ${e.chain}` },
      ],
      footer: 'Crypto payment verified on-chain',
    },
    stats,
  );
}

export async function alertSetupComplete(e: { serverName: string }): Promise<void> {
  const stats = await safeStats();
  await emit(
    {
      title: '✅ Server completed setup',
      color: ALERT_COLORS.success,
      description: `**${e.serverName}** finished the setup wizard — scoring is now active.`,
      fields: [{ name: 'Community', value: e.serverName }],
    },
    stats,
  );
}

export async function alertServerAction(e: {
  action: string;
  serverName: string;
  detail?: string;
  actor?: string;
}): Promise<void> {
  const stats = await safeStats();
  const color =
    e.action === 'block' ? ALERT_COLORS.danger : e.action === 'approve' ? ALERT_COLORS.success : ALERT_COLORS.info;
  await emit(
    {
      title: `🛠️ Admin action: ${e.action}`,
      color,
      fields: [
        { name: 'Server', value: e.serverName },
        ...(e.detail ? [{ name: 'Detail', value: e.detail } as AlertField] : []),
        ...(e.actor ? [{ name: 'By', value: e.actor } as AlertField] : []),
      ],
    },
    stats,
  );
}

/** On-demand full analytics report (the /admin "Send report to Discord" button). */
export async function sendPlatformReport(): Promise<boolean> {
  const s = await safeStats();
  if (!s) {
    await sendAdminAlert({ title: '📊 dcRep report', description: 'Could not load stats.', color: ALERT_COLORS.warn });
    return false;
  }
  return sendAdminAlert({
    title: '📊 dcRep platform report',
    color: ALERT_COLORS.info,
    fields: [
      {
        name: 'Servers',
        value: [
          `Total **${s.servers.total}**`,
          `Live (approved) **${s.servers.approved}**`,
          `Set up **${s.servers.setupComplete}**`,
          `New (7d) **${s.servers.new7d}**`,
          `Blocked **${s.servers.blocked}**`,
        ].join('\n'),
      },
      {
        name: 'Plans',
        value: [
          `Free **${s.plans.free}**`,
          `Community **${s.plans.community}**`,
          `Pro **${s.plans.pro}**`,
          `Enterprise **${s.plans.enterprise}**`,
        ].join('\n'),
      },
      { name: 'Members', value: [`Tracked **${s.members.memberships}**`, `Unique **${s.members.unique}**`].join('\n') },
      {
        name: 'Revenue',
        value: [
          `Total **${usd(s.revenue.totalUsd)}**`,
          `Last 30d **${usd(s.revenue.last30dUsd)}**`,
          `Paid invoices **${s.revenue.paidInvoices}**`,
          `Pending **${s.revenue.pendingInvoices}**`,
        ].join('\n'),
      },
      {
        name: 'Waitlist',
        value: [
          `Total **${s.waitlist.total}**`,
          `Pending **${s.waitlist.pending}**`,
          `New (7d) **${s.waitlist.new7d}**`,
        ].join('\n'),
      },
    ],
    footer: 'On-demand report',
  });
}
