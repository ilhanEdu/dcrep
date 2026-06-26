/**
 * App header — brand, primary nav, and auth state. Server-rendered; reads the
 * session and shows sign-in or the user's avatar + notifications bell.
 */

import { getSession } from '@/lib/session';
import { avatarStyle, initials } from '@/lib/display';
import { NotificationsBell } from './NotificationsBell';

export async function Header() {
  const session = await getSession();
  const user = session?.user;

  return (
    <header className="appbar">
      <a href="/" className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="dcRep" width={24} height={24} className="brand-mark" />
        dcRep
      </a>
      <nav>
        <a className="navlink" href="/docs">Docs</a>
        <a className="navlink" href="/pricing">Pricing</a>
        {user && <a className="navlink" href="/dashboard">Dashboard</a>}
      </nav>
      <div style={{ flex: 1 }} />
      {user ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <NotificationsBell />
          <a href="/dashboard/settings" title={user.username} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            {user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt={user.username} width={32} height={32} style={{ width: 32, height: 32, borderRadius: 9, objectFit: 'cover', display: 'block' }} />
            ) : (
              <span
                className="display"
                style={{ width: 32, height: 32, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, ...avatarStyle(user.id || user.username) }}
              >
                {initials(user.username || 'U')}
              </span>
            )}
          </a>
          <a className="btn btn-ghost" href="/api/auth/signout">Sign out</a>
        </div>
      ) : (
        <a className="btn btn-primary" href="/login?callbackUrl=/dashboard">Sign in with Discord</a>
      )}
    </header>
  );
}
