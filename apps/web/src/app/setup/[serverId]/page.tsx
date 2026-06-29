/**
 * Setup wizard page (§5.17). Admin-only; loads the guild's channels + roles via
 * the bot token and hands them to the client wizard.
 */

import { DEFAULT_TIERS } from '@dcrep/shared';
import { requireAdmin } from '@/lib/session';
import { listGuildChannels, listGuildRoles } from '@/lib/discord';
import { isServerApproved } from '@/lib/waitlist';
import { isPlatformAdmin } from '@/lib/platform-admin';
import { WaitlistedNotice } from '@/components/WaitlistedNotice';
import { SetupWizard } from './SetupWizard';
import { saveSetup } from './actions';

export const dynamic = 'force-dynamic';

export default async function SetupPage({ params }: { params: { serverId: string } }) {
  const access = await requireAdmin(params.serverId);

  if (!isServerApproved(access.server) && !isPlatformAdmin(access.discordUserId)) {
    return <WaitlistedNotice serverName={access.server.name} />;
  }
  const [channels, roles] = await Promise.all([
    listGuildChannels(access.server.discordGuildId),
    listGuildRoles(access.server.discordGuildId),
  ]);

  return (
    <main className="page" style={{ maxWidth: 720 }}>
      <header style={{ marginBottom: 24 }}>
        <div className="eyebrow">Setup · {access.server.name}</div>
        <h1 className="display" style={{ fontSize: 28, fontWeight: 700, margin: '6px 0 0' }}>Set up dcRep</h1>
      </header>
      <SetupWizard
        serverId={params.serverId}
        channels={channels.map((c) => ({ id: c.id, name: c.name }))}
        roles={roles.map((r) => ({ id: r.id, name: r.name }))}
        tiers={DEFAULT_TIERS.map((t) => ({ tier: t.tier, level: t.level, label: t.label, minScore: t.minScore, color: t.color }))}
        save={saveSetup}
      />
    </main>
  );
}
