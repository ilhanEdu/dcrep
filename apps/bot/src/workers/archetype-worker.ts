/**
 * Archetype worker (§4.13 / §2.9) — monthly job. Recomputes each member's
 * primary + secondary archetypes and upserts the `archetypes` row.
 */

import { eq } from 'drizzle-orm';
import { computeArchetypes } from '@dcrep/scoring';
import { allMemberIds, archetypes, db, gatherArchetypeSignals } from '@dcrep/db';

export async function runArchetypes(now: Date = new Date()): Promise<{ updated: number }> {
  const ids = await allMemberIds(db);
  let updated = 0;
  for (const id of ids) {
    const signals = await gatherArchetypeSignals(db, id, now);
    const result = computeArchetypes(signals);

    const existing = await db
      .select({ id: archetypes.id })
      .from(archetypes)
      .where(eq(archetypes.serverMemberId, id))
      .limit(1);
    const values = {
      primaryArchetype: result.primary,
      secondaryArchetypes: result.secondary,
      computedAt: now,
    };
    if (existing[0]) {
      await db.update(archetypes).set(values).where(eq(archetypes.id, existing[0].id));
    } else {
      await db.insert(archetypes).values({ serverMemberId: id, ...values });
    }
    updated++;
  }
  return { updated };
}
