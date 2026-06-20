/**
 * Settings (§5.7) — privacy opt-out, vacation mode, notification preferences,
 * data export, and deletion request.
 */

import { db, getMemberServers, members } from '@dcrep/db';
import { eq } from 'drizzle-orm';
import { requireUser } from '@/lib/session';
import { SettingsControls } from './SettingsControls';
import { togglePrivacy, toggleVacation, saveNotifPrefs, requestDeletion } from './actions';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await requireUser();
  const servers = await getMemberServers(db, session.user.id);

  const [me] = await db.select({ globalData: members.globalData }).from(members).where(eq(members.discordUserId, session.user.id)).limit(1);
  const global = (me?.globalData as Record<string, unknown>) ?? {};
  const notifPrefs = (global.notificationPrefs as Record<string, boolean>) ?? {};
  const deletionRequested = typeof global.deletionRequestedAt === 'string';

  return (
    <main className="page" style={{ maxWidth: 720 }}>
      <header style={{ marginBottom: 24 }}>
        <div className="eyebrow">Settings</div>
        <h1 className="display" style={{ fontSize: 30, fontWeight: 700, margin: '6px 0 0' }}>Account &amp; privacy</h1>
      </header>

      <SettingsControls
        servers={servers.map((s) => ({ serverId: s.serverId, name: s.name, optedOut: s.optedOut, vacationMode: s.vacationMode }))}
        notifPrefs={notifPrefs}
        deletionRequested={deletionRequested}
        actions={{ togglePrivacy, toggleVacation, saveNotifPrefs, requestDeletion }}
      />
    </main>
  );
}
