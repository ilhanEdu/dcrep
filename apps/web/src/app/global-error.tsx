'use client';

/**
 * Last-resort boundary for errors thrown in the root layout itself. It replaces
 * the entire document, so styles are inlined (globals.css isn't applied here).
 */

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0c0d11',
          color: '#e8eaf0',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ textAlign: 'center', maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ color: '#a6abbd', margin: '0 0 22px' }}>
            dcRep hit an unexpected error. Please try again.
          </p>
          <button
            onClick={() => reset()}
            style={{
              padding: '10px 18px',
              borderRadius: 10,
              border: 'none',
              background: '#5865f2',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
          {error.digest && (
            <div style={{ fontSize: 11, color: '#888fa1', marginTop: 18, fontFamily: 'monospace' }}>
              Ref: {error.digest}
            </div>
          )}
        </div>
      </body>
    </html>
  );
}
