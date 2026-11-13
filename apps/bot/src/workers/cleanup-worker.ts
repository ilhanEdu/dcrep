/**
 * Retention & cleanup worker (§7.4 / §6.9) — daily job.
 *
 *  - Anonymizes stored message text older than the 30-day active window (keeps
 *    storage flat and removes retained content the scorer no longer needs).
 *  - Purges members whose deletion request has passed the 30-day grace period.
 */

import {
  anonymizeStaleContent,
  clearScoreResetSchedule,
  db,
  dueScoreResets,
  findExpiredDeletions,
  purgeMember,
  purgeStaleWebEvents,
  resetServerScores,
} from '@dcrep/db';

const CONTENT_RETENTION_DAYS = 30;
const DELETION_GRACE_DAYS = 30;
/** Analytics rows. Long enough for month-over-month trends, short enough that
 *  the table stays small. The visitor hash already rotates daily, so this is
 *  about storage rather than about re-anonymizing anything. */
const ANALYTICS_RETENTION_DAYS = 400;

export async function runCleanup(): Promise<{
  anonymized: number;
  purged: number;
  resets: number;
  webEventsPurged: number;
}> {
  const anonymized = await anonymizeStaleContent(db, CONTENT_RETENTION_DAYS);
  const webEventsPurged = await purgeStaleWebEvents(db, ANALYTICS_RETENTION_DAYS);

  const expired = await findExpiredDeletions(db, DELETION_GRACE_DAYS);
  for (const m of expired) {
    await purgeMember(db, m.memberId);
  }

  // §16 #4 — execute score resets whose 24h delay has elapsed.
  const resets = await dueScoreResets(db);
  for (const serverId of resets) {
    await resetServerScores(db, serverId, null);
    await clearScoreResetSchedule(db, serverId);
  }

  return { anonymized, purged: expired.length, resets: resets.length, webEventsPurged };
}
