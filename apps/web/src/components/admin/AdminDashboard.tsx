'use client';

import { useState } from 'react';

interface ServerRow {
  id: string;
  name: string;
  plan: string;
  status: string | null;
  currentPeriodEnd: string | null;
  blockedAt: string | null;
  blockReason: string | null;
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

export function AdminDashboard({ servers, promos, invoices }: { servers: ServerRow[]; promos: PromoRow[]; invoices: InvoiceRow[] }) {
  const [tab, setTab] = useState<'servers' | 'promos' | 'payments'>('servers');
  const tabStyle = (a: boolean): React.CSSProperties => ({ padding: '8px 16px', cursor: 'pointer', fontWeight: 600, fontSize: 14, borderBottom: `2px solid ${a ? 'var(--accent)' : 'transparent'}`, color: a ? 'var(--text)' : 'var(--text-3)' });

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border)', marginBottom: 20 }}>
        <div style={tabStyle(tab === 'servers')} onClick={() => setTab('servers')}>Servers</div>
        <div style={tabStyle(tab === 'promos')} onClick={() => setTab('promos')}>Promo codes</div>
        <div style={tabStyle(tab === 'payments')} onClick={() => setTab('payments')}>Payments</div>
      </div>
      {tab === 'servers' && <Servers rows={servers} />}
      {tab === 'promos' && <Promos rows={promos} />}
      {tab === 'payments' && <Payments rows={invoices} />}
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
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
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
