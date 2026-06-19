/**
 * Channel-flooding prevention.
 *
 * Diminishing returns: each additional message by the same author in the same
 * channel within 24h is worth 60% of the previous one, and there's a daily cap
 * per channel. This is not a penalty — it scales the credit of marginal posts.
 */

import { noFlag, type DetectionResult } from './types.js';
import { CHANNEL_FLOODING } from './constants.js';

/**
 * Multiplier for the Nth (0-indexed) message of the day in a channel.
 * 1st = 1.0, 2nd = 0.6, 3rd = 0.36, …, 0 beyond the daily cap.
 */
export function floodingMultiplier(indexInChannelToday: number): number {
  if (indexInChannelToday >= CHANNEL_FLOODING.dailyCapPerChannel) return 0;
  return CHANNEL_FLOODING.diminishingFactor ** indexInChannelToday;
}

export interface ChannelMessage {
  channelId: string;
  at: Date;
}

/**
 * Given an author's messages today grouped by channel, returns per-message
 * weight multipliers (chronological within each channel).
 */
export function computeFloodingWeights(messages: ChannelMessage[]): number[] {
  const counts = new Map<string, number>();
  return [...messages]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map((m) => {
      const idx = counts.get(m.channelId) ?? 0;
      counts.set(m.channelId, idx + 1);
      return floodingMultiplier(idx);
    });
}

/** Flags a member who has hit the daily cap in any channel (informational). */
export function detectChannelFlooding(
  memberId: string,
  messages: ChannelMessage[],
): DetectionResult {
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m.channelId, (counts.get(m.channelId) ?? 0) + 1);

  const overCap = [...counts.entries()].filter(
    ([, n]) => n > CHANNEL_FLOODING.dailyCapPerChannel,
  );
  if (overCap.length === 0) return noFlag('channel_flooding');

  return {
    flagged: true,
    flagType: 'channel_flooding',
    involvedMemberIds: [memberId],
    evidence: { channels: Object.fromEntries(overCap) },
    action: {},
  };
}
