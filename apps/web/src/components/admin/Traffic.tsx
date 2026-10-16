'use client';

import { AreaChart } from '@/components/ui/AreaChart';
import { BarList } from '@/components/ui/BarList';
import { Metric } from '@/components/ui/Metric';

/**
 * Traffic view for /admin.
 *
 * Everything is single-hue by construction — one series on the trend, length
 * on the breakdowns. The tier palette fails categorical colour validation, so
 * encoding anything here by hue would be unreadable for a colour-blind
 * operator and, at t3/t4, for everyone else too.
 */

export interface TrafficDay {
  day: string;
  visitors: number;
  pageviews: number;
}
export interface Breakdown {
  label: string;
  visitors: number;
  pageviews: number;
}
export interface TrafficProps {
  summary: {
    visitors: number;
    sessions: number;
    pageviews: number;
    bounceRate: number;
    previous: { visitors: number; sessions: number; pageviews: number; bounceRate: number };
  };
  series: TrafficDay[];
  pages: Breakdown[];
  referrers: Breakdown[];
  sources: Breakdown[];
  countries: Breakdown[];
  devices: Breakdown[];
  conversion: { visitors: number; inviteClicks: number; ctaClicks: number; inviteRate: number };
  windowDays: number;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Panel({
  title,
  aside,
  children,
  flush,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  flush?: boolean;
}) {
  return (
    <div className="panel">
      <div className="panel-head">
        <div className="panel-title">{title}</div>
        {aside && <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{aside}</span>}
      </div>
      {flush ? children : <div className="panel-body">{children}</div>}
    </div>
  );
}

const toItems = (rows: Breakdown[]) =>
  rows.map((r) => ({ label: r.label, value: r.visitors }));

export function Traffic(p: TrafficProps) {
  const s = p.summary;
  const noData = s.pageviews === 0 && s.previous.pageviews === 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {noData && (
        <div className="card" style={{ borderColor: 'var(--warn)', fontSize: 13 }}>
          No traffic recorded yet. Pageviews land here as soon as a build including{' '}
          <b className="mono">/api/track</b> is deployed and someone visits the site.
        </div>
      )}

      <div className="metric-grid stagger">
        <Metric label="Visitors" value={s.visitors} previous={s.previous.visitors} index={0} accent />
        <Metric label="Sessions" value={s.sessions} previous={s.previous.sessions} index={1} />
        <Metric label="Pageviews" value={s.pageviews} previous={s.previous.pageviews} index={2} />
        <Metric
          label="Bounce rate"
          value={s.bounceRate}
          previous={s.previous.bounceRate}
          format={pct}
          invertDelta
          index={3}
        />
      </div>

      <Panel
        title={`Daily visitors · last ${p.windowDays} days`}
        aside={`peak ${Math.max(...p.series.map((d) => d.visitors), 0)}`}
      >
        <AreaChart
          points={p.series.map((d) => ({ label: shortDate(d.day), value: d.visitors }))}
          unit="visitors"
          height={140}
        />
      </Panel>

      <Panel title={`Top of funnel · last ${p.windowDays} days`}>
        <div className="metric-grid stagger" style={{ marginBottom: 12 }}>
          <Metric label="Visitors" value={p.conversion.visitors} caption="unique, deduped daily" index={0} />
          <Metric
            label="Invite clicks"
            value={p.conversion.inviteClicks}
            caption="clicked add-to-server"
            index={1}
          />
          <Metric
            label="Visitor → invite"
            value={p.conversion.inviteRate}
            format={pct}
            caption="conversion"
            accent
            index={2}
          />
        </div>
        <p style={{ fontSize: 11.5, color: 'var(--text-3)', margin: 0 }}>
          Stops at the click. Linking an anonymous visitor to the server they go on to install would
          need an identifier surviving the Discord OAuth round trip — the activation funnel picks the
          story up from there.
        </p>
      </Panel>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 12 }}>
        <Panel title="Top pages" flush>
          <BarList items={toItems(p.pages)} empty="No pageviews yet." unit="visitors" />
        </Panel>
        <Panel title="Referrers" flush>
          <BarList items={toItems(p.referrers)} empty="No referrers yet." unit="visitors" />
        </Panel>
        <Panel title="Campaign sources" flush>
          <BarList items={toItems(p.sources)} empty="No tagged campaigns yet." unit="visitors" />
        </Panel>
        <Panel title="Countries" flush>
          <BarList items={toItems(p.countries)} empty="No geo data yet." unit="visitors" />
        </Panel>
        <Panel title="Devices" flush>
          <BarList items={toItems(p.devices)} empty="No device data yet." unit="visitors" />
        </Panel>
      </div>
    </div>
  );
}
