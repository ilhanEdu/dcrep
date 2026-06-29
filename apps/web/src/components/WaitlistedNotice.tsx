/**
 * Shown in place of the setup wizard / server dashboard when a server hasn't
 * been approved during the closed-beta waitlist. Read-only, friendly, and a
 * dead end on purpose — the owner has already added the bot; they just need us
 * to flip them live.
 */

export function WaitlistedNotice({ serverName }: { serverName: string }) {
  return (
    <main className="page" style={{ maxWidth: 560 }}>
      <div className="card" style={{ textAlign: 'center', padding: 48 }}>
        <div className="eyebrow" style={{ justifyContent: 'center' }}>Closed beta</div>
        <h1 className="display" style={{ fontSize: 24, fontWeight: 700, margin: '8px 0 0' }}>
          {serverName} is on the waitlist
        </h1>
        <p style={{ color: 'var(--text-2)', marginTop: 12, lineHeight: 1.6 }}>
          dcRep is in a private early-access phase while we polish it with a small
          group of communities. The bot is installed and waiting — once we activate
          your server, scoring, leaderboards, and your dashboard turn on automatically.
        </p>
        <p style={{ color: 'var(--text-3)', fontSize: 13.5, marginTop: 14 }}>
          Haven&apos;t requested access yet? Join the waitlist and we&apos;ll be in touch.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 20 }}>
          <a className="btn btn-primary" href="/waitlist">Join the waitlist</a>
          <a className="btn btn-ghost" href="/docs">Read the docs</a>
        </div>
      </div>
    </main>
  );
}
