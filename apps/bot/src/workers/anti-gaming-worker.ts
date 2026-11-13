/**
 * Anti-gaming sweeps — the detections that are properties of a graph rather
 * than of a single event.
 *
 * Pairwise reaction trading is caught inline on `messageReactionAdd`, because
 * the pair's own history is enough to judge it. A rotating ring (A→B→C→A) is
 * not: no single pair is ever mutual, so it is invisible from any one edge and
 * only appears when the server's whole reaction graph is looked at at once.
 * That makes it a sweep, not a hook.
 *
 * Cadence is a balance. Too rare and a farm collects a full cycle's rewards
 * before anyone notices; too often and every run re-reads a large reaction log
 * to answer a question whose answer moves slowly. Six-hourly sits inside the
 * 72h trading window, so a ring is seen many times over while it is still
 * forming.
 */

import { db, activeServerIds } from '@dcrep/db';
import { sweepReactionRings } from '../services/anti-gaming-service.js';

/** Servers scanned per run. Bounded so one sweep cannot run unboundedly long. */
const MAX_SERVERS = 500;
/** Sweeps in flight — each is one large read plus a possible write. */
const CONCURRENCY = 3;

export interface RingSweepResult {
  servers: number;
  ringsFound: number;
  membersFlagged: number;
}

export async function runReactionRingSweep(): Promise<RingSweepResult> {
  const serverIds = await activeServerIds(db, MAX_SERVERS);
  let ringsFound = 0;
  let membersFlagged = 0;

  for (let i = 0; i < serverIds.length; i += CONCURRENCY) {
    const slice = serverIds.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      slice.map((id) =>
        sweepReactionRings(id).catch((err) => {
          // One server's bad data must not end the sweep for everyone else.
          console.error(`[anti-gaming] ring sweep failed for server ${id}:`, err);
          return [] as string[];
        }),
      ),
    );
    for (const affected of results) {
      if (affected.length > 0) {
        ringsFound++;
        membersFlagged += affected.length;
      }
    }
  }

  return { servers: serverIds.length, ringsFound, membersFlagged };
}
