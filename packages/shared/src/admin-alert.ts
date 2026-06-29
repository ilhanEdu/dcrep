/**
 * Admin alerts → a private Discord channel via webhook. Used by both the web app
 * and the bot to ping the operator about every meaningful platform event
 * (signups, installs, payments, admin actions) with a live analytics snapshot.
 *
 * Delivery is a webhook (not a bot DM) so it works even when the bot is offline
 * — most events originate from the always-on web app. Point ADMIN_ALERT_WEBHOOK_URL
 * at a channel only you can see. Falls back to WAITLIST_WEBHOOK_URL for back-compat.
 */

export const ALERT_COLORS = {
  info: 0x5865f2,
  success: 0x3aa675,
  money: 0xf5a623,
  warn: 0xe0a800,
  danger: 0xef4444,
} as const;

export interface AlertField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface AdminAlert {
  title: string;
  description?: string;
  fields?: AlertField[];
  color?: number;
  footer?: string;
}

export function adminAlertWebhookUrl(): string | undefined {
  return process.env.ADMIN_ALERT_WEBHOOK_URL || process.env.WAITLIST_WEBHOOK_URL || undefined;
}

export function adminAlertConfigured(): boolean {
  return Boolean(adminAlertWebhookUrl());
}

/**
 * Post an alert. Never throws — a failed alert must never break the action that
 * triggered it. Returns true if a webhook was configured and the post succeeded.
 */
export async function sendAdminAlert(alert: AdminAlert): Promise<boolean> {
  const url = adminAlertWebhookUrl();
  if (!url) {
    console.log('[admin-alert]', alert.title, alert.fields?.map((f) => `${f.name}=${f.value}`).join(' ') ?? '');
    return false;
  }
  const embed = {
    title: alert.title.slice(0, 256),
    description: alert.description?.slice(0, 4096),
    color: alert.color ?? ALERT_COLORS.info,
    fields: (alert.fields ?? []).slice(0, 25).map((f) => ({
      name: f.name.slice(0, 256),
      value: (f.value || '—').slice(0, 1024),
      inline: f.inline ?? true,
    })),
    timestamp: new Date().toISOString(),
    footer: { text: (alert.footer ?? 'dcRep').slice(0, 2048) },
  };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [embed], allowed_mentions: { parse: [] } }),
    });
    if (!res.ok) {
      console.error('[admin-alert] webhook returned', res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[admin-alert] post failed:', err);
    return false;
  }
}
