/**
 * Waitlist gating (closed-beta layer). A single master switch — WAITLIST_MODE —
 * hides public access behind a waitlist while a handful of manually-approved
 * servers use the full product. When the flag is off, every check below is a
 * pass-through, so flipping it restores the public app with zero code changes.
 *
 * A server counts as approved if EITHER:
 *   - its Discord guild id is listed in WAITLIST_APPROVED_GUILDS (env allowlist,
 *     instant, no DB write — the simplest manual lever), or
 *   - its `config.waitlistApproved` flag is true (set from the admin panel).
 *
 * Approval state lives in the existing `servers.config` jsonb column, so this
 * whole layer needs NO schema migration.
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

export interface ApprovableServer {
  discordGuildId: string;
  config?: unknown;
}

/** True if a server may use the full product (always true when the gate is off). */
export function isServerApproved(server: ApprovableServer): boolean {
  if (!waitlistMode()) return true;
  if (approvedGuildIds().includes(server.discordGuildId)) return true;
  const cfg = server.config as Record<string, unknown> | null | undefined;
  return cfg?.waitlistApproved === true;
}

/**
 * Where an "Add dcRep to your server" button should point. During the waitlist
 * it funnels the public to the signup page; otherwise the real Discord invite.
 */
export function inviteHref(realInviteUrl: string): string {
  return waitlistMode() ? '/waitlist' : realInviteUrl;
}
