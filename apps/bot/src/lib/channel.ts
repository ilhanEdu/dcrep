/**
 * Resolve a Discord channel to its dcRep ChannelType + scoring weight.
 *
 * Order of precedence:
 *   1. Admin-assigned `channel_configs` row (set in the setup wizard / admin
 *      config) — this is authoritative, and is the only way to mark a channel
 *      `excluded` or apply a per-channel weight override.
 *   2. Channel-name heuristic (sensible default for unconfigured channels).
 *   3. 'general'.
 */

import type { ChannelType } from '@dcrep/shared';
import type { Message } from 'discord.js';
import { db, getChannelConfig } from '@dcrep/db';

const NAME_HINTS: [RegExp, ChannelType][] = [
  [/help|support|questions|q-?a/i, 'help'],
  [/showcase|show-?off|projects|builds/i, 'showcase'],
  [/resource|links|library/i, 'resources'],
  [/announce|news/i, 'announcements'],
  [/discuss|general-?dev|topics/i, 'discussion'],
  [/spam|off-?topic|memes|shitpost/i, 'burst_allowed'],
];

function heuristicType(message: Message): ChannelType {
  const name = 'name' in message.channel ? (message.channel.name ?? '') : '';
  for (const [re, type] of NAME_HINTS) {
    if (re.test(name)) return type;
  }
  return 'general';
}

/**
 * Resolve a channel's type + scoring weight for the given dcRep server.
 * `weight` is the admin-configured multiplier (default 1).
 */
/**
 * Channel config changes only when an admin edits it, but it was read from the
 * database on *every scored message*. A short TTL removes that round-trip from
 * the hot path while keeping edits visible within a minute.
 */
const CONFIG_TTL_MS = 60_000;
const CACHE_MAX = 10_000;
const configCache = new Map<
  string,
  { value: { channelType: ChannelType; customWeight: number | null } | null; expiresAt: number }
>();

/** Drop cached channel config (call after an admin edit). */
export function invalidateChannelConfig(serverId?: string): void {
  if (!serverId) return configCache.clear();
  for (const key of configCache.keys()) {
    if (key.startsWith(`${serverId}:`)) configCache.delete(key);
  }
}

export async function resolveChannel(
  serverId: string,
  message: Message,
): Promise<{ type: ChannelType; weight: number }> {
  const key = `${serverId}:${message.channelId}`;
  const now = Date.now();
  const hit = configCache.get(key);

  let configured: { channelType: ChannelType; customWeight: number | null } | null;
  if (hit && hit.expiresAt > now) {
    configured = hit.value;
  } else {
    // A config read failure falls back to the name heuristic rather than
    // dropping the message — but is not cached, so it retries next time.
    const fetched = await getChannelConfig(db, serverId, message.channelId).catch(() => undefined);
    if (fetched === undefined) return { type: heuristicType(message), weight: 1 };
    configured = fetched;
    if (configCache.size > CACHE_MAX) configCache.clear();
    configCache.set(key, { value: configured, expiresAt: now + CONFIG_TTL_MS });
  }

  if (configured) {
    return { type: configured.channelType, weight: configured.customWeight ?? 1 };
  }
  return { type: heuristicType(message), weight: 1 };
}

/** Convenience for callers that only need the type. */
export async function resolveChannelType(
  serverId: string,
  message: Message,
): Promise<ChannelType> {
  return (await resolveChannel(serverId, message)).type;
}
