/**
 * Decay worker (§4.13 / §2.8) — daily job.
 *
 * This worker no longer computes or writes scores. Decay is now part of
 * `recomputeMemberScore` (see the note there): the 30-day window is the single
 * source of truth for `server_members.score`, and inactivity decay is a
 * deterministic function applied on top of it, with tier-floor protection.
 *
 * All this job does is *trigger* a recompute for members whose score would have
 * drifted since they went quiet — members who, by definition, generate no
 * events of their own to trigger one.
 *
 * It walks the table in keyset-paginated batches with bounded concurrency. The
 * previous version selected every member row on the platform into memory with
 * no LIMIT and then did two writes each in a serial loop, which does not
 * survive a real member count on a 512MB instance.
 */

import { DECAY } from '@dcrep/scoring';
import { db, decayCandidates, recomputeMemberScore } from '@dcrep/db';

/** Rows fetched per page. */
const PAGE_SIZE = 500;
/** Recomputes in flight at once — kept below the DB pool (10). */
const CONCURRENCY = 4;
/** Safety valve so a pathological run can't loop forever. */
const MAX_PAGES = 200;

export interface DecayRunResult {
  processed: number;
  decayed: number;
  pages: number;
}

export async function runDecay(now: Date = new Date()): Promise<DecayRunResult> {
  let processed = 0;
  let decayed = 0;
  let pages = 0;
  let afterId: string | undefined;

  while (pages < MAX_PAGES) {
    const batch = await decayCandidates(db, {
      graceDays: DECAY.graceDays,
      afterId,
      limit: PAGE_SIZE,
      now,
    });
    if (batch.length === 0) break;
    pages++;
    afterId = batch[batch.length - 1]!.id;

    for (let i = 0; i < batch.length; i += CONCURRENCY) {
      const slice = batch.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        slice.map((m) =>
          recomputeMemberScore(db, m.id, now).catch((err) => {
            // One bad member must not abort the whole sweep.
            console.error(`[decay] recompute failed for ${m.id}:`, err);
            return null;
          }),
        ),
      );
      for (const r of results) {
        processed++;
        if (r && r.current.score < r.previous.score) decayed++;
      }
    }

    if (batch.length < PAGE_SIZE) break;
  }

  if (pages >= MAX_PAGES) {
    console.warn(`[decay] hit the ${MAX_PAGES}-page cap — some members were not processed this run`);
  }
  return { processed, decayed, pages };
}
