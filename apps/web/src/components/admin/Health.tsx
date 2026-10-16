'use client';

/**
 * Retention + per-server health.
 *
 * Install counts only ever go up, so they can look healthy while every server
 * that ever installed has gone quiet. These two views are what tell you the
 * difference.
 */

export interface RetentionCohort {
  week: string;
  size: number;
  retained: number[];
}
export interface ServerHealthRow {
  id: string;
  name: string;
  plan: string;
  setupComplete: boolean;
  members: number;
  contributions7d: number;
  contributions30d: number;
  lastActivity: string | null;
  status: 'active' | 'quiet' | 'dormant' | 'never';
}
export interface HealthProps {
  cohorts: RetentionCohort[];
  servers: ServerHealthRow[];
  retentionWeeks: number;
}

const STATUS: Record<ServerHealthRow['status'], { label: string; color: string; hint: string }> = {
  active: { label: 'Active', color: 'var(--good)', hint: 'scored activity in the last 7 days' },
  quiet: { label: 'Quiet', color: 'var(--warn)', hint: 'active in the last 30 days, not the last 7' },
  dormant: { label: 'Dormant', color: 'var(--bad)', hint: 'no scored activity in 30 days' },
  never: { label: 'Never active', color: 'var(--text-3)', hint: 'installed but never produced a contribution' },
};

const th: React.CSSProperties = {
  textAlign: 'left',
  fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: 0.4,
  color: 'var(--text-3)',
  fontWeight: 600,
  padding: '10px 12px',
  borderBottom: '1px solid var(--border)',
  whiteSpace: 'nowrap',
};
const td: React.CSSProperties = {
  fontSize: 12.5,
  padding: '11px 12px',
  borderBottom: '1px solid var(--border)',
  whiteSpace: 'nowrap',
};

function relative(iso: string | null): string {
  if (!iso) return 'never';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function Retention({ cohorts, weeks }: { cohorts: RetentionCohort[]; weeks: number }) {
  if (cohorts.length === 0) {
    return (
      <div className="card" style={{ fontSize: 13, color: 'var(--text-3)' }}>
        No servers have installed in the last {weeks} weeks, so there are no cohorts to track yet.
      </div>
    );
  }

  const columns = Array.from({ length: weeks }, (_, i) => i);

  return (
    <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
        <div className="eyebrow">Retention by install week</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 4 }}>
          Share of each week&apos;s installs still producing scored activity N weeks later.
        </div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={th}>Cohort</th>
            <th style={th}>Servers</th>
            {columns.map((w) => (
              <th key={w} style={{ ...th, textAlign: 'center' }}>W{w}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cohorts.map((c) => (
            <tr key={c.week}>
              <td style={td}>{new Date(c.week).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td>
              <td style={{ ...td, color: 'var(--text-3)' }}>{c.size}</td>
              {columns.map((w) => {
                const value = c.retained[w];
                // Cells beyond the cohort's age aren't zero — they haven't
                // happened yet. Rendering them as 0% would invent a cliff.
                if (value === undefined) {
                  return <td key={w} style={{ ...td, textAlign: 'center', color: 'var(--text-3)' }}>·</td>;
                }
                const rate = c.size > 0 ? value / c.size : 0;
                return (
                  <td
                    key={w}
                    className="heat-cell"
                    title={`${value} of ${c.size} servers still active`}
                    style={{
                      ...td,
                      // Sequential: one hue, intensity carries magnitude. The
                      // percentage is printed in every cell, so the value never
                      // depends on reading the shade.
                      background: `color-mix(in srgb, var(--accent) ${Math.round(rate * 55)}%, transparent)`,
                      fontWeight: w === 0 ? 400 : 600,
                    }}
                  >
                    {Math.round(rate * 100)}%
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Health({ cohorts, servers, retentionWeeks }: HealthProps) {
  const counts = servers.reduce<Record<string, number>>((acc, s) => {
    acc[s.status] = (acc[s.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="metric-grid stagger">
        {(Object.keys(STATUS) as ServerHealthRow['status'][]).map((k, i) => (
          <div key={k} className="metric" style={{ '--i': i } as React.CSSProperties} title={STATUS[k].hint}>
            {/* The status colour rides on the pill, which always carries its
                text label — colour alone never conveys the state. */}
            <div className="pill" style={{ color: STATUS[k].color }}>
              {STATUS[k].label}
            </div>
            <div className="metric-value" style={{ marginTop: 8 }}>{counts[k] ?? 0}</div>
            <div className="metric-foot">
              {servers.length > 0 ? `${Math.round(((counts[k] ?? 0) / servers.length) * 100)}% of servers` : '—'}
            </div>
          </div>
        ))}
      </div>

      <Retention cohorts={cohorts} weeks={retentionWeeks} />

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
          <div className="eyebrow">Server health</div>
        </div>
        {servers.length === 0 ? (
          <div style={{ padding: '18px 14px', fontSize: 13, color: 'var(--text-3)' }}>No servers yet.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={th}>Server</th>
                <th style={th}>Status</th>
                <th style={th}>Plan</th>
                <th style={th}>Members</th>
                <th style={th}>7d</th>
                <th style={th}>30d</th>
                <th style={th}>Last activity</th>
              </tr>
            </thead>
            <tbody>
              {servers.map((s) => (
                <tr key={s.id}>
                  <td style={td}>
                    <b>{s.name}</b>
                    {!s.setupComplete && (
                      <span style={{ color: 'var(--warn)', fontSize: 11.5 }}> · setup incomplete</span>
                    )}
                  </td>
                  <td style={td} title={STATUS[s.status].hint}>
                    <span style={{ color: STATUS[s.status].color, fontWeight: 600 }}>
                      ● {STATUS[s.status].label}
                    </span>
                  </td>
                  <td style={{ ...td, textTransform: 'capitalize' }}>{s.plan}</td>
                  <td style={{ ...td, color: 'var(--text-3)' }}>{s.members}</td>
                  <td className="mono" style={td}>{s.contributions7d}</td>
                  <td className="mono" style={{ ...td, color: 'var(--text-3)' }}>{s.contributions30d}</td>
                  <td style={{ ...td, color: 'var(--text-3)' }}>{relative(s.lastActivity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
