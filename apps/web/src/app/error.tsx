'use client';

/**
 * Route error boundary. Catches errors thrown while rendering a page (server or
 * client) and shows a branded recovery screen instead of a raw crash. The app
 * header from the root layout still renders above this.
 */

import { useEffect } from 'react';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[ui] route error:', error);
  }, [error]);

  return (
    <main className="page" style={{ maxWidth: 560, textAlign: 'center', paddingTop: 80 }}>
      <div className="card" style={{ padding: 40 }}>
        <div className="display" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
          Something went wrong
        </div>
        <p style={{ color: 'var(--text-2)', marginBottom: 22 }}>
          An unexpected error occurred while loading this page. You can try again, or head back home.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => reset()}>Try again</button>
          <a className="btn btn-ghost" href="/">Go home</a>
        </div>
        {error.digest && (
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 20 }}>
            Ref: {error.digest}
          </div>
        )}
      </div>
    </main>
  );
}
