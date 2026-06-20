/** Prompts admins to finish setup; scoring is paused until they do (§16 #11). */
export function SetupBanner({ serverId, isAdmin }: { serverId: string; isAdmin: boolean }) {
  return (
    <div
      className="card row-between"
      style={{ borderColor: 'color-mix(in oklab, var(--warn) 45%, var(--border))', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}
    >
      <div>
        <div style={{ fontWeight: 700, color: 'var(--warn)' }}>Setup isn&apos;t finished — scoring is paused</div>
        <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 2 }}>
          {isAdmin
            ? 'Complete the setup wizard to assign channels and start tracking reputation.'
            : 'An admin needs to finish the dcRep setup wizard before reputation starts tracking.'}
        </div>
      </div>
      {isAdmin && <a className="btn btn-primary" href={`/setup/${serverId}`}>Finish setup</a>}
    </div>
  );
}
