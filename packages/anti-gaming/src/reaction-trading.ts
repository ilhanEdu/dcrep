/**
 * Reaction-trading detection.
 *
 * Two members who repeatedly react to each other's content (>= 5 mutual within
 * 72h), especially with asymmetric/immediate timing, are flagged and their
 * reactions to each other are reduced to weight 0.1.
 */

import { noFlag, type DetectionResult } from './types.js';
import { REACTION_TRADING } from './constants.js';

export interface ReactionEvent {
  reactorId: string;
  authorId: string;
  at: Date;
}

export function detectReactionTrading(
  memberA: string,
  memberB: string,
  events: ReactionEvent[],
  now: Date = new Date(),
): DetectionResult {
  const windowMs = REACTION_TRADING.windowHours * 3_600_000;
  const inWindow = events.filter((e) => now.getTime() - e.at.getTime() <= windowMs);

  const aToB = inWindow.filter((e) => e.reactorId === memberA && e.authorId === memberB);
  const bToA = inWindow.filter((e) => e.reactorId === memberB && e.authorId === memberA);
  const mutual = Math.min(aToB.length, bToA.length);

  if (aToB.length + bToA.length < REACTION_TRADING.minMutual || mutual === 0) {
    return noFlag('reaction_trading');
  }

  // Immediacy: reactions returned within `immediateSeconds` of the original.
  let immediatePairs = 0;
  for (const a of aToB) {
    if (
      bToA.some(
        (b) =>
          Math.abs(b.at.getTime() - a.at.getTime()) <=
          REACTION_TRADING.immediateSeconds * 1000,
      )
    ) {
      immediatePairs++;
    }
  }

  const total = aToB.length + bToA.length;
  if (total < REACTION_TRADING.minMutual) return noFlag('reaction_trading');

  return {
    flagged: true,
    flagType: 'reaction_trading',
    involvedMemberIds: [memberA, memberB],
    evidence: {
      aToB: aToB.length,
      bToA: bToA.length,
      mutual,
      immediatePairs,
      windowHours: REACTION_TRADING.windowHours,
    },
    action: { weightMultiplier: REACTION_TRADING.reducedWeight },
  };
}

/** Build undirected pair keys from a reaction log to scan all suspect pairs. */
export function scanReactionPairs(
  events: ReactionEvent[],
  now: Date = new Date(),
): DetectionResult[] {
  const byPair = new Map<string, ReactionEvent[]>();
  for (const e of events) {
    const key = [e.reactorId, e.authorId].sort().join('::');
    (byPair.get(key) ?? byPair.set(key, []).get(key)!).push(e);
  }
  const results: DetectionResult[] = [];
  for (const [key, evs] of byPair) {
    const [a, b] = key.split('::') as [string, string];
    const r = detectReactionTrading(a, b, evs, now);
    if (r.flagged) results.push(r);
  }
  return results;
}
