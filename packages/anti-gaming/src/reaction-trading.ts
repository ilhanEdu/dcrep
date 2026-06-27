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

/**
 * Rotating-ring detection.
 *
 * Pairwise trading only catches A↔B. A ring of three or more members who react
 * in a rotation (A→B→C→A) is never "mutual" between any single pair, so it slips
 * past {@link detectReactionTrading}. This scans the directed reaction graph for
 * a closed loop: a connected group (>= `ringMinNodes`) of strong edges where
 * every member both gives and receives strong reactions within the group.
 *
 * A legitimately popular author (many incoming reactions, few outgoing) forms no
 * closed loop and is never flagged.
 */
export function detectReactionRing(
  events: ReactionEvent[],
  now: Date = new Date(),
): DetectionResult {
  const windowMs = REACTION_TRADING.windowHours * 3_600_000;
  const inWindow = events.filter(
    (e) => now.getTime() - e.at.getTime() <= windowMs && e.reactorId !== e.authorId,
  );

  // Count directed reactor→author edges, keep only "strong" ones.
  const directed = new Map<string, number>();
  for (const e of inWindow) {
    const k = `${e.reactorId}::${e.authorId}`;
    directed.set(k, (directed.get(k) ?? 0) + 1);
  }
  const out = new Map<string, Set<string>>();
  const inc = new Map<string, Set<string>>();
  const adj = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, a: string, b: string) =>
    (m.get(a) ?? m.set(a, new Set()).get(a)!).add(b);
  for (const [k, count] of directed) {
    if (count < REACTION_TRADING.ringMinEdgeCount) continue;
    const [a, b] = k.split('::') as [string, string];
    add(out, a, b);
    add(inc, b, a);
    add(adj, a, b);
    add(adj, b, a);
  }

  // Walk connected components; flag the first that forms a closed loop.
  const seen = new Set<string>();
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const comp: string[] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const n = stack.pop()!;
      comp.push(n);
      for (const m of adj.get(n) ?? []) {
        if (!seen.has(m)) {
          seen.add(m);
          stack.push(m);
        }
      }
    }
    if (comp.length < REACTION_TRADING.ringMinNodes) continue;
    const inComp = new Set(comp);
    const closed = comp.every(
      (n) =>
        [...(out.get(n) ?? [])].some((m) => inComp.has(m)) &&
        [...(inc.get(n) ?? [])].some((m) => inComp.has(m)),
    );
    if (closed) {
      return {
        flagged: true,
        flagType: 'reaction_trading',
        involvedMemberIds: comp,
        evidence: {
          ring: comp,
          size: comp.length,
          minEdgeCount: REACTION_TRADING.ringMinEdgeCount,
          windowHours: REACTION_TRADING.windowHours,
        },
        action: { weightMultiplier: REACTION_TRADING.reducedWeight },
      };
    }
  }
  return noFlag('reaction_trading');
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
