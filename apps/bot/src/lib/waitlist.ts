/**
 * Bot-side mirror of the web waitlist gate. While WAITLIST_MODE is on, the bot
 * stays dormant in any server that hasn't been approved — it registers + greets
 * the guild but pauses scoring until approval (same shape as the setup gate).
 *
 * Approval source (no schema migration needed):
 *   - WAITLIST_APPROVED_GUILDS env allowlist (Discord guild ids), or
 *   - the server's config.waitlistApproved flag (set from the admin panel).
 */

export function waitlistMode(): boolean {
  const v = (process.env.WAITLIST_MODE ?? '').trim().toLowerCase();
  return v === 'on' || v === '1' || v === 'true' || v === 'yes';
}

export function approvedGuildIds(): string[] {
  return (process.env.WAITLIST_APPROVED_GUILDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** True if a server may be scored (always true when the gate is off). */
export function isServerApproved(server: { discordGuildId: string; config?: unknown }): boolean {
  if (!waitlistMode()) return true;
  if (approvedGuildIds().includes(server.discordGuildId)) return true;
  const cfg = server.config as Record<string, unknown> | null | undefined;
  return cfg?.waitlistApproved === true;
}

/**
 * Small servers skip the waitlist entirely — a stranger must be able to
 * install and feel the product without waiting on a manual approval. Set
 * WAITLIST_AUTO_APPROVE_MAX_MEMBERS=0 to disable auto-approval.
 */
export function autoApproveMaxMembers(): number {
  const raw = Number(process.env.WAITLIST_AUTO_APPROVE_MAX_MEMBERS ?? '500');
  return Number.isFinite(raw) && raw >= 0 ? raw : 500;
}
