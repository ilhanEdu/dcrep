/**
 * Branded 404. Shown for unknown routes and for `notFound()` calls (e.g. a
 * profile or server that doesn't exist). The root layout's header renders above.
 */

export default function NotFound() {
  return (
    <main className="page" style={{ maxWidth: 560, textAlign: 'center', paddingTop: 80 }}>
      <div className="card" style={{ padding: 40 }}>
        <div className="mono" style={{ fontSize: 13, color: 'var(--accent-2)', fontWeight: 600 }}>404</div>
        <div className="display" style={{ fontSize: 24, fontWeight: 700, margin: '8px 0' }}>
          Page not found
        </div>
        <p style={{ color: 'var(--text-2)', marginBottom: 22 }}>
          This page doesn&apos;t exist, or the profile or server you&apos;re looking for isn&apos;t available.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <a className="btn btn-primary" href="/">Go home</a>
          <a className="btn btn-ghost" href="/docs">Browse docs</a>
        </div>
      </div>
    </main>
  );
}
