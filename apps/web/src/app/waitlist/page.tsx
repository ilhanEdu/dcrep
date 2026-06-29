/**
 * Public waitlist signup (/waitlist). The destination for every "Add dcRep"
 * style CTA while WAITLIST_MODE is on. Always reachable, even when the gate is
 * off, so links never 404.
 */

import type { Metadata } from 'next';
import { Footer } from '@/components/Footer';
import { WaitlistForm } from './WaitlistForm';

export const metadata: Metadata = {
  title: 'Request early access',
  description: 'dcRep is in private early access. Join the waitlist to get your community in.',
};

export default function WaitlistPage() {
  return (
    <>
      <main className="page" style={{ maxWidth: 560 }}>
        <header style={{ marginBottom: 24, textAlign: 'center' }}>
          <div className="eyebrow" style={{ justifyContent: 'center' }}>Private early access</div>
          <h1 className="display" style={{ fontSize: 32, fontWeight: 700, margin: '8px 0 0', letterSpacing: '-0.03em' }}>
            Get your community on dcRep
          </h1>
          <p style={{ color: 'var(--text-2)', marginTop: 12, lineHeight: 1.6 }}>
            We&apos;re onboarding a small group of communities first so we can make
            dcRep great before opening it to everyone. Tell us about yours and we&apos;ll
            reach out with access.
          </p>
        </header>
        <WaitlistForm />
        <p style={{ color: 'var(--text-3)', fontSize: 13, textAlign: 'center', marginTop: 18 }}>
          Curious how it works? <a href="/docs" style={{ color: 'var(--accent)' }}>Read the docs</a> ·{' '}
          <a href="/pricing" style={{ color: 'var(--accent)' }}>See pricing</a>
        </p>
      </main>
      <Footer />
    </>
  );
}
