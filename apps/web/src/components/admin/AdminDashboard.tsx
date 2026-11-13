'use client';

import { useState } from 'react';
import type { CohortFunnel, PlatformStats } from '@dcrep/db';
import { Traffic, type TrafficProps } from './Traffic';
import { Health, type HealthProps } from './Health';

/** Human labels for the activation stages, in funnel order. */
const STAGE_LABELS: Record<string, string> = {
  server_registered: 'Installed',
  server_approved: 'Approved',
  setup_completed: 'Setup done',
  backfill_completed: 'Backfilled',
  checkout_started: 'Checkout',
  plan_activated: 'Paid',
};

interface ServerRow {
  id: string;
  name: string;
  plan: string;
  status: string | null;
  currentPeriodEnd: string | null;
  blockedAt: string | null;
  blockReason: string | null;
  waitlistApproved: boolean;
}
interface PromoRow {
  id: string;
  code: string;
  kind: string;
  value: number;
  planRestriction: string | null;
  boundDiscordId: string | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  perUserLimit: number;
  active: boolean;
  startsAt: string | null;
  expiresAt: string | null;
}
interface InvoiceRow {
  id: string;
  serverId: string;
  plan: string;
  token: string;
  chain: string;
  amountUsd: string;
  status: string;
  txHash: string | null;
  payerAddress: string | null;
  createdAt: string;
}
interface WaitlistRow {
  id: string;
  discordHandle: string | null;
  email: string | null;
  serverName: string;
  note: string | null;
  status: string;
  createdAt: string;
}

const EXPLORER_TX: Record<string, string> = {
  ethereum: 'https://etherscan.io/tx/',
  bsc: 'https://bscscan.com/tx/',
};

const PLANS = ['free', 'community', 'pro', 'enterprise'];
const box: React.CSSProperties = { padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 13 };

async function post(url: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  return { ok: res.ok, error: d.error };
}

export function AdminDashboard({ servers, promos, invoices, waitlist, stats, alertConfigured, funnel, traffic, health }: { servers: ServerRow[]; promos: PromoRow[]; invoices: InvoiceRow[]; waitlist: WaitlistRow[]; stats: PlatformStats; alertConfigured: boolean; funnel: CohortFunnel; traffic: TrafficProps; health: HealthProps }) {
  const [tab, setTab] = useState<'overview' | 'traffic' | 'health' | 'servers' | 'waitlist' | 'promos' | 'payments'>('overview');
  const tabStyle = (a: boolean): React.CSSProperties => ({ padding: '8px 16px', cursor: 'pointer', fontWeight: 600, fontSize: 14, borderBottom: `2px solid ${a ? 'var(--accent)' : 'transparent'}`, color: a ? 'var(--text)' : 'var(--text-3)' });
  const pending = waitlist.filter((w) => w.status === 'pending').length;

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border)', marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={tabStyle(tab === 'overview')} onClick={() => setTab('overview')}>Overview</div>
        <div style={tabStyle(tab === 'traffic')} onClick={() => setTab('traffic')}>Traffic</div>
        <div style={tabStyle(tab === 'health')} onClick={() => setTab('health')}>Retention</div>
        <div style={tabStyle(tab === 'servers')} onClick={() => setTab('servers')}>Servers</div>
        <div style={tabStyle(tab === 'waitlist')} onClick={() => setTab('waitlist')}>
          Waitlist{pending > 0 && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: 'var(--bg)', background: 'var(--accent)', borderRadius: 999, padding: '1px 7px' }}>{pending}</span>}
        </div>
        <div style={tabStyle(tab === 'promos')} onClick={() => setTab('promos')}>Promo codes</div>
        <div style={tabStyle(tab === 'payments')} onClick={() => setTab('payments')}>Payments</div>
      </div>
      {tab === 'overview' && <Overview stats={stats} alertConfigured={alertConfigured} funnel={funnel} />}
      {tab === 'traffic' && <Traffic {...traffic} />}
      {tab === 'health' && <Health {...health} />}
      {tab === 'servers' && <Servers rows={servers} />}
      {tab === 'waitlist' && <Waitlist rows={waitlist} />}
      {tab === 'promos' && <Promos rows={promos} />}
      {tab === 'payments' && <Payments rows={invoices} />}
    </div>
  );
}

// ── Overview / analytics ─────────────────────────────────────
function Stat({ label, value, sub, index = 0, accent }: { label: string; value: string | number; sub?: string; index?: number; accent?: boolean }) {
  return (
    <div className={`metric${accent ? ' metric-accent' : ''}`} style={{ '--i': index } as React.CSSProperties}>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">{sub}</div>
    </div>
  );
}

/** Section heading above a metric row. */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>
      {children}
    </div>
  );
}

/**
 * Activation funnel for one install cohort.
 *
 * Each stage is measured against a fixed denominator — the servers that
 * installed inside the window — so a percentage here is always a real
 * proportion. The previous version counted each stage independently over a
 * trailing window, which compared unrelated populations and could show a later
 * stage as larger than an earlier one.
 */
function Funnel({ funnel }: { funnel: CohortFunnel }) {
  if (funnel.cohortSize === 0) {
    return (
      <div className="card" style={{ fontSize: 13, color: 'var(--text-3)' }}>
        No servers installed in the last {funnel.windowDays} days, so there&apos;s no cohort to
        measure yet. Stages appear here once servers start installing.
      </div>
    );
  }

  return (
    <section className="card">
      <div className="row-between" style={{ marginBottom: 12 }}>
        <div className="eyebrow">Activation funnel · last {funnel.windowDays} days</div>
        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
          {funnel.cohortSize} server{funnel.cohortSize === 1 ? '' : 's'} in cohort
        </span>
      </div>
      {/* Width encodes the proportion, so the drop-off is visible as a shape
          rather than something you have to read six numbers to reconstruct.
          Equal-width boxes hid exactly the thing this chart exists to show. */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {funnel.stages.map((stage, i) => {
          const prev = i > 0 ? funnel.stages[i - 1]! : null;
          // Drop measured against the stage above, for the "where do we lose
          // them" read. It can be negative when a server reaches a later stage
          // without the earlier one — surfaced rather than clamped.
          const drop = prev && prev.servers > 0 ? 1 - stage.servers / prev.servers : null;

          return (
            <div
              key={stage.event}
              className="bar-row"
              style={{ '--i': i, borderBottom: 0, padding: '10px 12px', borderRadius: 'var(--radius-sm)' } as React.CSSProperties}
            >
              <div
                className="bar-fill"
                style={{
                  width: `${Math.max(stage.ofCohort * 100, 1.5)}%`,
                  opacity: 0.1 + stage.ofCohort * 0.16,
                  '--i': i,
                } as React.CSSProperties}
                aria-hidden
              />
              <span className="bar-label" style={{ fontWeight: 600 }}>
                {STAGE_LABELS[stage.event] ?? stage.event}
              </span>
              <span style={{ position: 'relative', display: 'flex', alignItems: 'baseline', gap: 10 }}>
                {drop !== null && drop > 0.001 && (
                  <span style={{ fontSize: 11, color: 'var(--bad)', fontVariantNumeric: 'tabular-nums' }}>
                    −{Math.round(drop * 100)}%
                  </span>
                )}
                <span style={{ fontSize: 11.5, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
                  {Math.round(stage.ofCohort * 100)}%
                </span>
                <b className="mono" style={{ fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{stage.servers}</b>
              </span>
            </div>
          );
        })}
      </div>
      <p style={{ fontSize: 11.5, color: 'var(--text-3)', margin: '12px 0 0' }}>
        Counts servers that <i>reached</i> each stage at or after installing — not that they passed
        through every prior one. A server that pays without finishing setup shows under Paid and not
        under Setup done, which is worth seeing rather than smoothing over.
      </p>
    </section>
  );
}

function Overview({ stats: s, alertConfigured, funnel }: { stats: PlatformStats; alertConfigured: boolean; funnel: CohortFunnel }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const usd = (n: number) => `$${n.toFixed(2)}`;

  async function sendReport() {
    setBusy(true); setMsg(null);
    const r = await post('/api/admin/report', {});
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: 'Report sent to your Discord.' } : { ok: false, text: r.error ?? 'Failed.' });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>Platform analytics</b>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {msg && <span style={{ fontSize: 12, color: msg.ok ? 'var(--good)' : 'var(--bad)' }}>{msg.text}</span>}
          <button className="btn btn-primary" disabled={busy} onClick={sendReport} title={alertConfigured ? '' : 'Set ADMIN_ALERT_WEBHOOK_URL first'}>
            {busy ? 'Sending…' : '📤 Send report to my Discord'}
          </button>
        </div>
      </div>
      {!alertConfigured && (
        <div className="card" style={{ borderColor: 'var(--warn)', color: 'var(--warn)', fontSize: 13 }}>
          No alert channel configured. Set <b className="mono">ADMIN_ALERT_WEBHOOK_URL</b> (a private Discord channel webhook) to receive live event alerts and reports.
        </div>
      )}

      <Funnel funnel={funnel} />

      <GroupLabel>Servers</GroupLabel>
      <div className="metric-grid stagger">
        <Stat label="Total servers" value={s.servers.total} sub={`+${s.servers.new7d} this week`}  index={0} />
        <Stat label="Live (approved)" value={s.servers.approved}  index={1} />
        <Stat label="Set up" value={s.servers.setupComplete}  index={2} />
        <Stat label="Blocked" value={s.servers.blocked}  index={3} />
      </div>

      <GroupLabel>Plans</GroupLabel>
      <div className="metric-grid stagger">
        <Stat label="Free" value={s.plans.free}  index={0} />
        <Stat label="Community" value={s.plans.community}  index={1} />
        <Stat label="Pro" value={s.plans.pro}  index={2} />
        <Stat label="Enterprise" value={s.plans.enterprise}  index={3} />
      </div>

      <GroupLabel>Members &amp; revenue</GroupLabel>
      <div className="metric-grid stagger">
        <Stat label="Memberships" value={s.members.memberships} sub={`${s.members.unique} unique members`}  index={0} />
        <Stat label="Total revenue" value={usd(s.revenue.totalUsd)} sub={`${usd(s.revenue.last30dUsd)} last 30d`}  index={1} />
        <Stat label="Paid invoices" value={s.revenue.paidInvoices}  index={2} />
        <Stat label="Pending invoices" value={s.revenue.pendingInvoices}  index={3} />
      </div>

      <GroupLabel>Waitlist</GroupLabel>
      <div className="metric-grid stagger">
        <Stat label="Total signups" value={s.waitlist.total} sub={`+${s.waitlist.new7d} this week`}  index={0} />
        <Stat label="Pending" value={s.waitlist.pending}  index={1} />
      </div>
    </div>
  );
}

function Servers({ rows }: { rows: ServerRow[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.length === 0 && <p style={{ color: 'var(--text-3)' }}>No servers yet.</p>}
      {rows.map((s) => <ServerCard key={s.id} s={s} />)}
    </div>
  );
}

function ServerCard({ s }: { s: ServerRow }) {
  const [plan, setPlan] = useState(s.plan);
  const [days, setDays] = useState(30);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = Boolean(s.blockedAt);
  const approved = s.waitlistApproved;

  async function act(body: unknown) {
    setBusy(true); setMsg(null);
    const r = await post('/api/admin/server', { serverId: s.id, ...(body as object) });
    setBusy(false);
    if (r.ok) { setMsg('Saved — refresh to see changes.'); }
    else setMsg(r.error ?? 'Failed.');
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderColor: blocked ? 'var(--bad)' : 'var(--border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <b>{s.name}</b>{' '}
          <span style={{ fontSize: 12, color: 'var(--text-3)', textTransform: 'capitalize' }}>· {s.plan}{s.currentPeriodEnd ? ` until ${new Date(s.currentPeriodEnd).toLocaleDateString()}` : ''}</span>
          {blocked && <span style={{ fontSize: 12, color: 'var(--bad)' }}> · BLOCKED{s.blockReason ? ` (${s.blockReason})` : ''}</span>}
          <span style={{ fontSize: 12, color: approved ? 'var(--good)' : 'var(--warn)' }}> · {approved ? 'APPROVED' : 'WAITLISTED'}</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {approved
          ? <button className="btn btn-ghost" disabled={busy} onClick={() => act({ action: 'unapprove' })} style={{ color: 'var(--warn)' }}>Revoke access</button>
          : <button className="btn btn-primary" disabled={busy} onClick={() => act({ action: 'approve' })}>Approve access</button>}
        <span style={{ width: 1, height: 22, background: 'var(--border)' }} />
        <select value={plan} onChange={(e) => setPlan(e.target.value)} style={box}>
          {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <input type="number" value={days} min={0} onChange={(e) => setDays(Number(e.target.value))} style={{ ...box, width: 80 }} title="days" />
        <button className="btn btn-ghost" disabled={busy} onClick={() => act({ action: 'grant', plan, days })}>Grant</button>
        {blocked
          ? <button className="btn btn-ghost" disabled={busy} onClick={() => act({ action: 'unblock' })}>Unblock</button>
          : <button className="btn btn-ghost" disabled={busy} onClick={() => { const reason = prompt('Block reason?') ?? ''; act({ action: 'block', reason }); }} style={{ color: 'var(--bad)' }}>Block</button>}
      </div>
      {msg && <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{msg}</div>}
    </div>
  );
}

// ── Waitlist ─────────────────────────────────────────────────
const WL_STATUSES = ['pending', 'contacted', 'approved', 'declined'];
const wlStatusColor = (s: string): string =>
  s === 'approved' ? 'var(--good)' : s === 'contacted' ? 'var(--accent)' : s === 'declined' ? 'var(--text-3)' : 'var(--warn)';

function Waitlist({ rows }: { rows: WaitlistRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="card" style={{ padding: 28, color: 'var(--text-3)' }}>
        No signups yet. When someone submits the <b style={{ color: 'var(--text-2)' }}>/waitlist</b> form they&apos;ll
        appear here. Once they add the bot, approve their server from the <b style={{ color: 'var(--text-2)' }}>Servers</b> tab.
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map((w) => <WaitlistCard key={w.id} w={w} />)}
    </div>
  );
}

function WaitlistCard({ w }: { w: WaitlistRow }) {
  const [status, setStatus] = useState(w.status);
  const [busy, setBusy] = useState(false);

  async function changeStatus(next: string) {
    setStatus(next);
    setBusy(true);
    await post('/api/admin/waitlist', { action: 'status', id: w.id, status: next });
    setBusy(false);
  }
  async function del() {
    if (!confirm('Delete this signup?')) return;
    setBusy(true);
    const r = await post('/api/admin/waitlist', { action: 'delete', id: w.id });
    if (r.ok) location.reload();
    else setBusy(false);
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div>
          <b>{w.serverName}</b>
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}> · {new Date(w.createdAt).toLocaleString()}</span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color: wlStatusColor(status), textTransform: 'capitalize' }}>● {status}</span>
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-2)', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        {w.discordHandle && <span>💬 {w.discordHandle}</span>}
        {w.email && <span>✉️ {w.email}</span>}
        {!w.discordHandle && !w.email && <span style={{ color: 'var(--text-3)' }}>no contact provided</span>}
      </div>
      {w.note && <div style={{ fontSize: 13, color: 'var(--text-2)', background: 'var(--surface-2)', borderRadius: 8, padding: '8px 10px' }}>{w.note}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <select value={status} disabled={busy} onChange={(e) => changeStatus(e.target.value)} style={box}>
          {WL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button className="btn btn-ghost" disabled={busy} onClick={del} style={{ color: 'var(--bad)' }}>Delete</button>
      </div>
    </div>
  );
}

// ── shared table styles ──────────────────────────────────────
const th: React.CSSProperties = { textAlign: 'left', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4, color: 'var(--text-3)', fontWeight: 600, padding: '10px 12px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { fontSize: 12.5, padding: '11px 12px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap', verticalAlign: 'middle' };

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)' }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{hint}</span>}
    </label>
  );
}

const localToIso = (v: string): string | null => (v ? new Date(v).toISOString() : null);

function Promos({ rows }: { rows: PromoRow[] }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [show, setShow] = useState(rows.length === 0);
  const [f, setF] = useState({ code: '', kind: 'percent', value: 20, planRestriction: '', boundDiscordId: '', maxRedemptions: '', perUserLimit: '1', startsAt: '', expiresAt: '' });

  const valueHint =
    f.kind === 'percent' ? '1–100. Tip: 100 = free activation (no payment needed).'
    : f.kind === 'fixed' ? 'US dollars off. If it covers the full price, the plan activates free.'
    : 'Extra days added on top of the paid period.';

  async function create() {
    if (!f.code.trim()) { setMsg({ ok: false, text: 'Enter a code.' }); return; }
    setBusy(true); setMsg(null);
    const r = await post('/api/admin/promo', {
      action: 'create', code: f.code.trim(), kind: f.kind, value: Number(f.value),
      planRestriction: f.planRestriction || '', boundDiscordId: f.boundDiscordId.trim() || undefined,
      maxRedemptions: f.maxRedemptions ? Number(f.maxRedemptions) : null,
      perUserLimit: f.perUserLimit ? Number(f.perUserLimit) : 0,
      startsAt: localToIso(f.startsAt), expiresAt: localToIso(f.expiresAt),
    });
    setBusy(false);
    if (r.ok) { setMsg({ ok: true, text: 'Created.' }); setTimeout(() => location.reload(), 600); }
    else setMsg({ ok: false, text: r.error ?? 'Failed.' });
  }
  async function toggle(id: string, active: boolean) { await post('/api/admin/promo', { action: 'toggle', id, active }); location.reload(); }
  async function del(id: string) { if (confirm('Delete this code?')) { await post('/api/admin/promo', { action: 'delete', id }); location.reload(); } }

  const discount = (p: PromoRow) => p.kind === 'percent' ? `${p.value}% off` : p.kind === 'fixed' ? `$${(p.value / 100).toFixed(2)} off` : `+${p.value} days`;
  const status = (p: PromoRow): { label: string; color: string } => {
    if (!p.active) return { label: 'Disabled', color: 'var(--text-3)' };
    const now = Date.now();
    if (p.startsAt && now < Date.parse(p.startsAt)) return { label: 'Scheduled', color: 'var(--warn)' };
    if (p.expiresAt && now > Date.parse(p.expiresAt)) return { label: 'Expired', color: 'var(--bad)' };
    if (p.maxRedemptions != null && p.redemptionCount >= p.maxRedemptions) return { label: 'Used up', color: 'var(--bad)' };
    return { label: 'Active', color: 'var(--good)' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <b style={{ fontSize: 14 }}>Promo codes ({rows.length})</b>
        <button className="btn btn-primary" onClick={() => setShow((s) => !s)}>{show ? 'Close' : '+ New code'}</button>
      </div>

      {show && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
            <Field label="Code" hint="Case-insensitive. Shown to the buyer.">
              <input placeholder="LAUNCH20" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} style={{ ...box, textTransform: 'uppercase' }} />
            </Field>
            <Field label="Discount type">
              <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} style={box}>
                <option value="percent">Percentage off</option>
                <option value="fixed">Fixed $ off</option>
                <option value="free_days">Bonus days</option>
              </select>
            </Field>
            <Field label={f.kind === 'percent' ? 'Percent (%)' : f.kind === 'fixed' ? 'Dollars off ($)' : 'Bonus days'} hint={valueHint}>
              <input type="number" value={f.value} onChange={(e) => setF({ ...f, value: Number(e.target.value) })} style={box} />
            </Field>
            <Field label="Applies to plan">
              <select value={f.planRestriction} onChange={(e) => setF({ ...f, planRestriction: e.target.value })} style={box}>
                <option value="">Any plan</option>
                <option value="community">Community only</option>
                <option value="pro">Pro only</option>
              </select>
            </Field>
            <Field label="Total uses" hint="Blank = unlimited.">
              <input type="number" placeholder="∞" value={f.maxRedemptions} onChange={(e) => setF({ ...f, maxRedemptions: e.target.value })} style={box} />
            </Field>
            <Field label="Per-user limit" hint="How many times one user can use it. 0 = unlimited.">
              <input type="number" value={f.perUserLimit} onChange={(e) => setF({ ...f, perUserLimit: e.target.value })} style={box} />
            </Field>
            <Field label="Bind to Discord user ID" hint="Optional — only this user can redeem it.">
              <input placeholder="optional" value={f.boundDiscordId} onChange={(e) => setF({ ...f, boundDiscordId: e.target.value })} style={box} />
            </Field>
            <Field label="Starts" hint="Blank = active immediately (your local time).">
              <input type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} style={box} />
            </Field>
            <Field label="Expires" hint="Blank = never expires (your local time).">
              <input type="datetime-local" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} style={box} />
            </Field>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <button className="btn btn-primary" disabled={busy} onClick={create}>{busy ? 'Creating…' : 'Create code'}</button>
            {msg && <span style={{ fontSize: 12, color: msg.ok ? 'var(--good)' : 'var(--bad)' }}>{msg.text}</span>}
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <p style={{ color: 'var(--text-3)' }}>No promo codes yet.</p>
      ) : (
        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>
              <th style={th}>Code</th><th style={th}>Discount</th><th style={th}>Plan</th>
              <th style={th}>Used</th><th style={th}>Window</th><th style={th}>Status</th><th style={th}></th>
            </tr></thead>
            <tbody>
              {rows.map((p) => {
                const s = status(p);
                return (
                  <tr key={p.id}>
                    <td style={td}><b className="mono">{p.code}</b>{p.boundDiscordId && <span style={{ color: 'var(--text-3)' }}> · bound</span>}</td>
                    <td style={td}>{discount(p)}</td>
                    <td style={{ ...td, textTransform: 'capitalize' }}>{p.planRestriction ?? 'any'}</td>
                    <td style={td}>{p.redemptionCount}{p.maxRedemptions != null ? `/${p.maxRedemptions}` : ''}{p.perUserLimit > 0 ? ` · ${p.perUserLimit}/user` : ''}</td>
                    <td style={{ ...td, color: 'var(--text-3)', fontSize: 11.5 }}>
                      {p.startsAt ? new Date(p.startsAt).toLocaleDateString() : 'now'} → {p.expiresAt ? new Date(p.expiresAt).toLocaleDateString() : '∞'}
                    </td>
                    <td style={td}><span style={{ color: s.color, fontWeight: 600 }}>{s.label}</span></td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => toggle(p.id, !p.active)}>{p.active ? 'Disable' : 'Enable'}</button>{' '}
                      <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12, color: 'var(--bad)' }} onClick={() => del(p.id)}>Delete</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Payments({ rows }: { rows: InvoiceRow[] }) {
  const [q, setQ] = useState('');
  async function del(id: string) { if (confirm('Delete this payment record? This does not refund anything.')) { await post('/api/admin/invoice', { action: 'delete', id }); location.reload(); } }

  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? rows.filter((i) => [i.plan, i.status, i.token, i.chain, i.amountUsd, i.payerAddress ?? '', i.txHash ?? ''].join(' ').toLowerCase().includes(needle))
    : rows;
  const statusColor = (s: string) => s === 'paid' ? 'var(--good)' : s === 'pending' ? 'var(--warn)' : 'var(--text-3)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by plan, status, token, network, payer, or tx hash…"
        style={{ ...box, width: '100%', padding: '10px 12px' }}
      />
      {filtered.length === 0 ? (
        <p style={{ color: 'var(--text-3)' }}>{rows.length === 0 ? 'No payments yet.' : 'No matches.'}</p>
      ) : (
        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>
              <th style={th}>Date</th><th style={th}>Plan</th><th style={th}>Amount</th>
              <th style={th}>Network</th><th style={th}>Status</th><th style={th}>Payer</th><th style={th}>Tx</th><th style={th}></th>
            </tr></thead>
            <tbody>
              {filtered.map((i) => (
                <tr key={i.id}>
                  <td style={{ ...td, color: 'var(--text-3)' }}>{new Date(i.createdAt).toLocaleString()}</td>
                  <td style={{ ...td, textTransform: 'capitalize' }}>{i.plan}</td>
                  <td style={td}>${i.amountUsd} <span style={{ color: 'var(--text-3)' }}>{i.token}</span></td>
                  <td style={{ ...td, textTransform: 'capitalize' }}>{i.chain}</td>
                  <td style={td}><span style={{ color: statusColor(i.status), fontWeight: 600 }}>{i.status}</span></td>
                  <td style={{ ...td }}>{i.payerAddress ? <span className="mono" style={{ color: 'var(--text-3)' }}>{i.payerAddress.slice(0, 6)}…{i.payerAddress.slice(-4)}</span> : <span style={{ color: 'var(--text-3)' }}>—</span>}</td>
                  <td style={td}>{i.txHash ? <a className="mono" href={`${EXPLORER_TX[i.chain] ?? ''}${i.txHash}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>{i.txHash.slice(0, 8)}… ↗</a> : <span style={{ color: 'var(--text-3)' }}>—</span>}</td>
                  <td style={{ ...td, textAlign: 'right' }}>
                    <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12, color: 'var(--bad)' }} onClick={() => del(i.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
