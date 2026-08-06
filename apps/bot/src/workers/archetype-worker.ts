/**
 * Archetype worker (§4.13 / §2.9) — monthly job. Recomputes each member's
 * primary + secondary archetypes and upserts the `archetypes` row.
 *
 * Walks the member table in keyset-paginated pages with bounded concurrency,
 * for the same reason the decay worker does: the previous version selected
 * every member row on the platform into memory and then did three sequential
 * queries each in a serial loop, which does not survive a real member count on
 * a 512MB instance. A single failing member also aborted the entire monthly run
 * — and because the scheduler records the attempt either way, that meant one
 * bad row could silently cost every member their archetype for a month.
 */

import { computeArchetypes } from '@dcrep/scoring';
import { db, gatherArchetypeSignals, memberIdPage, upsertArchetype } from '@dcrep/db';

/** Rows fetched per page. */
const PAGE_SIZE = 500;
/** Members processed at once — kept below the DB pool (10). */
const CONCURRENCY = 4;
/** Safety valve so a pathological run can't loop forever. */
const MAX_PAGES = 500;

export interface ArchetypeRunResult {
  updated: number;
  failed: number;
  pages: number;
}

export async function runArchetypes(now: Date = new Date()): Promise<ArchetypeRunResult> {
  let updated = 0;
  let failed = 0;
  let pages = 0;
  let afterId: string | undefined;

  while (pages < MAX_PAGES) {
    const ids = await memberIdPage(db, { afterId, limit: PAGE_SIZE });
    if (ids.length === 0) break;
    pages++;
    afterId = ids[ids.length - 1]!;

    for (let i = 0; i < ids.length; i += CONCURRENCY) {
      const slice = ids.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        slice.map(async (id) => {
          try {
            const signals = await gatherArchetypeSignals(db, id, now);
            const result = computeArchetypes(signals);
            await upsertArchetype(db, {
              serverMemberId: id,
              primaryArchetype: result.primary,
              secondaryArchetypes: result.secondary,
              computedAt: now,
            });
            return true;
          } catch (err) {
            // One bad member must not abort the whole sweep.
            console.error(`[archetypes] failed for ${id}:`, err);
            return false;
          }
        }),
      );
      for (const ok of results) {
        if (ok) updated++;
        else failed++;
      }
    }

    if (ids.length < PAGE_SIZE) break;
  }

  if (pages >= MAX_PAGES) {
    console.warn(`[archetypes] hit the ${MAX_PAGES}-page cap — some members were not processed`);
  }
  return { updated, failed, pages };
}
