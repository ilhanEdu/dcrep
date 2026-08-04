/**
 * Shared contract between the web app and the Sarvam voice agent (apps/voice).
 *
 * The browser never tells the agent who it is talking to: the token route stamps
 * the caller's identity and standings into the LiveKit token as participant
 * metadata, and the agent reads them from there. So the agent's view of the user
 * is exactly as trustworthy as the signed-in session, and a user can't ask it to
 * read out someone else's rep by claiming to be them.
 */

/** One server the caller belongs to, as the agent sees it. */
export interface VoiceServerContext {
  serverId: string;
  name: string;
  score: number;
  tier: string;
}

/** The payload embedded in the LiveKit token as participant metadata. */
export interface VoiceContext {
  discordUserId: string;
  username: string;
  servers: VoiceServerContext[];
  /** Paths the agent is allowed to navigate the user to, resolved for this user. */
  allowedPaths: string[];
}

/** Data-channel messages the agent sends to the browser. */
export type VoiceMessage =
  | { type: 'navigate'; path: string }
  | { type: 'transcript'; role: 'user' | 'agent'; text: string };

export const VOICE_TOPIC = 'dcrep.ui';

/** Must match AGENT_NAME in apps/voice/agent.py. */
export const VOICE_AGENT_NAME = 'dcrep-voice';

/**
 * Guard the navigation the agent asks for. The allowlist is built server-side per
 * user, so even a prompt-injected agent can only move the browser between pages
 * this user could already open — never to another server's dashboard, and never
 * off-site.
 */
export function isAllowedPath(path: string, allowed: string[]): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  return allowed.includes(path);
}

/** Routes available to any signed-in user, independent of server membership. */
const GLOBAL_PATHS = [
  '/',
  '/dashboard',
  '/dashboard/settings',
  '/pricing',
  '/crypto',
  '/docs',
  '/docs/quickstart',
  '/docs/scoring',
  '/docs/tiers',
  '/docs/archetypes',
  '/docs/fairness',
  '/docs/commands',
  '/docs/plans',
  '/docs/faq',
  '/docs/admin',
  '/docs/privacy',
];

/**
 * Every path this user may be sent to. Per-server routes are expanded with the
 * user's real server ids; mod/admin-only areas are deliberately excluded — if the
 * agent sends someone there, the page's own guard would just redirect them back.
 */
export function buildAllowedPaths(servers: VoiceServerContext[]): string[] {
  const perServer = servers.flatMap((s) => [
    `/dashboard/${s.serverId}`,
    `/dashboard/${s.serverId}/recognize`,
    `/s/${s.serverId}/leaderboard`,
  ]);
  return [...GLOBAL_PATHS, ...perServer];
}
