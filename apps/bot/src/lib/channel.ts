/**
 * Resolve a Discord channel to its configured dcRep ChannelType.
 * Reads `channel_configs` for the server; falls back to a name heuristic, then
 * 'general'. (DB lookup is a TODO until the bot has a live connection.)
 */

import type { ChannelType } from '@dcrep/shared';
import type { Message } from 'discord.js';

const NAME_HINTS: [RegExp, ChannelType][] = [
  [/help|support|questions|q-?a/i, 'help'],
  [/showcase|show-?off|projects|builds/i, 'showcase'],
  [/resource|links|library/i, 'resources'],
  [/announce|news/i, 'announcements'],
  [/discuss|general-?dev|topics/i, 'discussion'],
  [/spam|off-?topic|memes|shitpost/i, 'burst_allowed'],
];

export async function resolveChannelType(message: Message): Promise<ChannelType> {
  // TODO: look up channel_configs by (serverId, channelDiscordId) first.
  const name = 'name' in message.channel ? (message.channel.name ?? '') : '';
  for (const [re, type] of NAME_HINTS) {
    if (re.test(name)) return type;
  }
  return 'general';
}
