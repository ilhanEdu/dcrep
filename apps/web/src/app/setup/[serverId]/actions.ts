'use server';

/** Setup-wizard server action (§5.17 / §6.2) — persist the initial config. */

import { redirect } from 'next/navigation';
import {
  completeSetup,
  db,
  saveServerConfig,
  trackFunnelEvent,
  upsertChannelConfigs,
  upsertTierConfigs,
} from '@dcrep/db';
import { requireAdmin } from '@/lib/session';
import { alertSetupComplete } from '@/lib/admin-alert';

export interface SetupInput {
  channels: { channelDiscordId: string; channelType: string }[];
  tiers: { tierNumber: number; minScore: number; discordRoleId: string | null }[];
  announcementChannelId: string | null;
}

export async function saveSetup(serverId: string, input: SetupInput): Promise<void> {
  const access = await requireAdmin(serverId);
  if (input.channels.length) await upsertChannelConfigs(db, access.server.id, input.channels);
  if (input.tiers.length) await upsertTierConfigs(db, access.server.id, input.tiers);
  await saveServerConfig(db, access.server.id, { announcementChannelId: input.announcementChannelId }, access.serverMemberId);
  const wasComplete = access.server.setupComplete;
  await completeSetup(db, access.server.id);
  if (!wasComplete) {
    await alertSetupComplete({ serverName: access.server.name });
    void trackFunnelEvent(db, 'setup_completed', access.server.id, {});
  }
  redirect(`/dashboard/${serverId}/admin`);
}
