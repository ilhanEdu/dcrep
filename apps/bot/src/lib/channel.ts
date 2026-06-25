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
export async function resolveChannel(
  serverId: string,
  message: Message,
): Promise<{ type: ChannelType; weight: number }> {
  const configured = await getChannelConfig(db, serverId, message.channelId).catch(() => null);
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
