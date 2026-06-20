/**
 * Cached wrappers for hot, low-churn reads (D19). Uses the Next data cache
 * (no Redis needed). Only cache serializable, Date-free shapes — `unstable_cache`
 * JSON-serializes, which would corrupt Date fields.
 */

import { unstable_cache } from 'next/cache';
import { db, getServer, trackedMemberCount } from '@dcrep/db';

/** Server summary (name, flags) — hit on every authorized server request. */
export const cachedGetServer = unstable_cache(
  (idOrGuildId: string) => getServer(db, idOrGuildId),
  ['server-lookup'],
  { revalidate: 30, tags: ['server'] },
);

/** Tracked-member count for the public leaderboard "not enough data" gate. */
export const cachedTrackedCount = unstable_cache(
  (serverId: string) => trackedMemberCount(db, serverId),
  ['tracked-count'],
  { revalidate: 60, tags: ['leaderboard'] },
);
