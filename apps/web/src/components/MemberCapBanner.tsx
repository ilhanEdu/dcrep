/**
 * Soft member-cap nag — shown to admins when a server exceeds its plan's member
 * limit. Non-blocking: scoring continues; this just prompts an upgrade.
 */
export function MemberCapBanner({
  serverId,
  count,
  cap,
  plan,
}: {
  serverId: string;
  count: number;
  cap: number;
  plan: string;
}) {
  return (
    <div
      className="card"
      style={{
        borderColor: 'var(--warn)',
        background: 'color-mix(in oklab, var(--warn) 8%, transparent)',
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        marginBottom: 16,
      }}
    >
      <div style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
        ⚠ This server has <b style={{ color: 'var(--text)' }}>{count.toLocaleString()}</b> members, over the{' '}
        <b style={{ textTransform: 'capitalize' }}>{plan}</b> plan limit of{' '}
        <b style={{ color: 'var(--text)' }}>{cap.toLocaleString()}</b>. Scoring still works — upgrade to stay within plan.
      </div>
      <a className="btn btn-primary" href={`/dashboard/${serverId}/admin/billing`} style={{ flex: 'none' }}>
        Upgrade plan
      </a>
    </div>
  );
}
