'use server';

/** Admin server actions (§5.13/§5.16) — config save + danger-zone score reset. */

import { revalidatePath } from 'next/cache';
import { db, scheduleScoreReset, saveServerConfig, type SaveConfigInput } from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { hasFeature } from '@/lib/plan';
import { clampInt } from '@/lib/security';

export async function saveConfig(serverId: string, input: SaveConfigInput): Promise<{ error?: string }> {
  const access = await requireAdmin(serverId);

  // ── Server-side validation (never trust the client) ──
  const sanitized: SaveConfigInput = {};

  if (input.weights) {
    const w = {
      Q: clampInt(input.weights.Q, 0, 100, 35),
      V: clampInt(input.weights.V, 0, 100, 30),
      I: clampInt(input.weights.I, 0, 100, 20),
      C: clampInt(input.weights.C, 0, 100, 15),
    };
    if (w.Q + w.V + w.I + w.C !== 100) return { error: 'Scoring weights must total 100.' };
    sanitized.weights = w;
  }
  if (input.decayPerDay !== undefined) sanitized.decayPerDay = clampInt(input.decayPerDay, 1, 5, 2);
  if (typeof input.leaderboardPublic === 'boolean') sanitized.leaderboardPublic = input.leaderboardPublic;
  if (input.announcementChannelId !== undefined) {
    sanitized.announcementChannelId = input.announcementChannelId
      ? String(input.announcementChannelId).slice(0, 20)
      : null;
  }

  // Custom scoring weights are a paid feature; strip them if the plan lacks it.
  if (sanitized.weights && !(await hasFeature(access.server.id, 'customWeights'))) {
    delete sanitized.weights;
    delete sanitized.decayPerDay;
    if (sanitized.leaderboardPublic === undefined && sanitized.announcementChannelId === undefined) {
      return { error: 'Custom scoring weights require an upgrade.' };
    }
  }

  await saveServerConfig(db, access.server.id, sanitized, access.serverMemberId);
  revalidatePath(`/dashboard/${serverId}/admin/config`);
  revalidatePath(`/dashboard/${serverId}/admin`);
  return {};
}

/** §16 #4 — schedules the reset 24h out (auto-export reminder shown in the UI). */
export async function resetScores(serverId: string): Promise<void> {
  const access = await requireAdmin(serverId);
  const runAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await scheduleScoreReset(db, access.server.id, runAt, access.serverMemberId);
  revalidatePath(`/dashboard/${serverId}/admin`);
  revalidatePath(`/dashboard/${serverId}/admin/danger`);
}
