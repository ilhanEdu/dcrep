import { Suspense } from 'react';
import { LoginButton } from './LoginButton';

export const metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <main className="page" style={{ maxWidth: 420, paddingTop: 90 }}>
      <div className="card" style={{ padding: 36, textAlign: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="dcRep" width={48} height={48} style={{ borderRadius: 12, margin: '0 auto 16px', display: 'block' }} />
        <div className="display" style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>
          Sign in to dcRep
        </div>
        <p style={{ color: 'var(--text-2)', fontSize: 14, marginBottom: 24 }}>
          Connect your Discord account to view your reputation, servers, and settings.
        </p>
        <Suspense fallback={<div className="btn btn-primary" style={{ width: '100%', padding: '12px 22px', opacity: 0.6 }}>Loading…</div>}>
          <LoginButton />
        </Suspense>
        <p style={{ color: 'var(--text-3)', fontSize: 12, marginTop: 16 }}>
          We only read your profile and the servers you share with dcRep.
        </p>
      </div>
    </main>
  );
}
