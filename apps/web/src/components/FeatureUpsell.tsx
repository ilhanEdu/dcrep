/** Shown when a server's plan lacks a paid feature. */
export function FeatureUpsell({ serverId, feature }: { serverId: string; feature: string }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: 40 }}>
      <div className="display" style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>{feature} is a paid feature</div>
      <p style={{ color: 'var(--text-2)', marginBottom: 18 }}>
        Upgrade your plan to unlock {feature.toLowerCase()} for this server.
      </p>
      <a className="btn btn-primary" href={`/dashboard/${serverId}/admin/billing`}>View plans</a>
    </div>
  );
}
