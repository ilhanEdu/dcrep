/**
 * Endorsement-ring detection.
 *
 * Builds a directed graph of endorsements and finds cycles of >= 3 nodes
 * (A→B→C→A). Members in a ring have their ring endorsements zeroed and enter a
 * 30-day endorsement cooldown. Immediate reciprocal endorsements (A↔B within a
 * few minutes) are also surfaced.
 */

import { noFlag, type DetectionResult } from './types.js';
import { ENDORSEMENT_RING } from './constants.js';

export interface EndorsementEdge {
  endorserId: string;
  targetId: string;
  at: Date;
}

/** Find directed cycles of length >= minCycleNodes using DFS. */
export function findCycles(edges: EndorsementEdge[], minNodes: number): string[][] {
  const adj = new Map<string, Set<string>>();
  for (const e of edges) {
    (adj.get(e.endorserId) ?? adj.set(e.endorserId, new Set()).get(e.endorserId)!).add(
      e.targetId,
    );
  }

  const cycles: string[][] = [];
  const seenCycle = new Set<string>();

  const dfs = (start: string, node: string, path: string[], visited: Set<string>) => {
    for (const next of adj.get(node) ?? []) {
      if (next === start && path.length >= minNodes) {
        const canonical = [...path].sort().join(',');
        if (!seenCycle.has(canonical)) {
          seenCycle.add(canonical);
          cycles.push([...path]);
        }
      } else if (!visited.has(next)) {
        visited.add(next);
        dfs(start, next, [...path, next], visited);
        visited.delete(next);
      }
    }
  };

  for (const node of adj.keys()) {
    dfs(node, node, [node], new Set([node]));
  }
  return cycles;
}

export function detectEndorsementRings(
  edges: EndorsementEdge[],
): DetectionResult[] {
  const cycles = findCycles(edges, ENDORSEMENT_RING.minCycleNodes);
  if (cycles.length === 0) return [noFlag('endorsement_ring')].filter((r) => r.flagged);

  return cycles.map((members) => ({
    flagged: true,
    flagType: 'endorsement_ring' as const,
    involvedMemberIds: members,
    evidence: { cycle: members, cycleLength: members.length },
    action: {
      weightMultiplier: 0,
      cooldownHours: ENDORSEMENT_RING.cooldownDays * 24,
    },
  }));
}

/** Immediate reciprocal endorsement (A→B and B→A within reciprocalSeconds). */
export function detectReciprocal(edges: EndorsementEdge[]): DetectionResult[] {
  const results: DetectionResult[] = [];
  const windowMs = ENDORSEMENT_RING.reciprocalSeconds * 1000;
  for (const a of edges) {
    for (const b of edges) {
      if (
        a.endorserId === b.targetId &&
        a.targetId === b.endorserId &&
        a.endorserId < a.targetId && // dedupe each pair once
        Math.abs(a.at.getTime() - b.at.getTime()) <= windowMs
      ) {
        results.push({
          flagged: true,
          flagType: 'endorsement_ring',
          involvedMemberIds: [a.endorserId, a.targetId],
          evidence: { reciprocal: true, gapSeconds: Math.abs(a.at.getTime() - b.at.getTime()) / 1000 },
          action: { weightMultiplier: 0, cooldownHours: ENDORSEMENT_RING.cooldownDays * 24 },
        });
      }
    }
  }
  return results;
}
