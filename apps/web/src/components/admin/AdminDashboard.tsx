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

function Promos({ rows }: { rows: PromoRow[] }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [f, setF] = useState({ code: '', kind: 'percent', value: 20, planRestriction: '', boundDiscordId: '', maxRedemptions: '', perUserLimit: 1, startsAt: '', expiresAt: '' });

  async function create() {
    setBusy(true); setMsg(null);
    const r = await post('/api/admin/promo', {
      action: 'create', code: f.code, kind: f.kind, value: Number(f.value),
      planRestriction: f.planRestriction || '', boundDiscordId: f.boundDiscordId || undefined,
      maxRedemptions: f.maxRedemptions ? Number(f.maxRedemptions) : null,
      perUserLimit: Number(f.perUserLimit), startsAt: f.startsAt || null, expiresAt: f.expiresAt || null,
    });
    setBusy(false);
    setMsg(r.ok ? 'Created — refresh to see it.' : (r.error ?? 'Failed.'));
  }
  async function toggle(id: string, active: boolean) { await post('/api/admin/promo', { action: 'toggle', id, active }); location.reload(); }
  async function del(id: string) { if (confirm('Delete this code?')) { await post('/api/admin/promo', { action: 'delete', id }); location.reload(); } }

  const valueLabel = (p: PromoRow) => p.kind === 'percent' ? `${p.value}% off` : p.kind === 'fixed' ? `$${(p.value / 100).toFixed(2)} off` : `+${p.value} days`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b style={{ fontSize: 14 }}>Create promo code</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          <input placeholder="CODE" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} style={box} />
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} style={box}>
            <option value="percent">percent (%)</option>
            <option value="fixed">fixed ($ off)</option>
            <option value="free_days">free days</option>
          </select>
          <input type="number" placeholder="value" value={f.value} onChange={(e) => setF({ ...f, value: Number(e.target.value) })} style={box} title={f.kind === 'percent' ? '1-100' : f.kind === 'fixed' ? 'USD off' : 'days'} />
          <select value={f.planRestriction} onChange={(e) => setF({ ...f, planRestriction: e.target.value })} style={box}>
            <option value="">any plan</option>
            <option value="community">community</option>
            <option value="pro">pro</option>
          </select>
          <input placeholder="bind to Discord ID (opt)" value={f.boundDiscordId} onChange={(e) => setF({ ...f, boundDiscordId: e.target.value })} style={box} />
          <input type="number" placeholder="max uses (blank=∞)" value={f.maxRedemptions} onChange={(e) => setF({ ...f, maxRedemptions: e.target.value })} style={box} />
          <input type="number" placeholder="per-user limit" value={f.perUserLimit} onChange={(e) => setF({ ...f, perUserLimit: Number(e.target.value) })} style={box} title="0 = unlimited" />
          <label style={{ fontSize: 11, color: 'var(--text-3)' }}>Starts<input type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} style={{ ...box, width: '100%' }} /></label>
          <label style={{ fontSize: 11, color: 'var(--text-3)' }}>Expires<input type="datetime-local" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} style={{ ...box, width: '100%' }} /></label>
        </div>
        <button className="btn btn-primary" disabled={busy} onClick={create} style={{ alignSelf: 'flex-start' }}>{busy ? 'Creating…' : 'Create'}</button>
        {msg && <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{msg}</div>}
      </div>

      {rows.map((p) => (
        <div key={p.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', opacity: p.active ? 1 : 0.55 }}>
          <div style={{ fontSize: 13 }}>
            <b className="mono">{p.code}</b> · {valueLabel(p)}
            {p.planRestriction && <span style={{ color: 'var(--text-3)' }}> · {p.planRestriction} only</span>}
            {p.boundDiscordId && <span style={{ color: 'var(--text-3)' }}> · bound</span>}
            <span style={{ color: 'var(--text-3)' }}> · used {p.redemptionCount}{p.maxRedemptions != null ? `/${p.maxRedemptions}` : ''}</span>
            {p.expiresAt && <span style={{ color: 'var(--text-3)' }}> · exp {new Date(p.expiresAt).toLocaleDateString()}</span>}
            {!p.active && <span style={{ color: 'var(--warn)' }}> · OFF</span>}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost" onClick={() => toggle(p.id, !p.active)}>{p.active ? 'Disable' : 'Enable'}</button>
            <button className="btn btn-ghost" onClick={() => del(p.id)} style={{ color: 'var(--bad)' }}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Payments({ rows }: { rows: InvoiceRow[] }) {
  if (rows.length === 0) return <p style={{ color: 'var(--text-3)' }}>No payments yet.</p>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map((i) => (
        <div key={i.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div>
              <span style={{ textTransform: 'capitalize' }}>{i.plan}</span> · ${i.amountUsd} {i.token} ({i.chain}) ·{' '}
              <span style={{ color: i.status === 'paid' ? 'var(--good)' : i.status === 'pending' ? 'var(--warn)' : 'var(--text-3)' }}>{i.status}</span>
            </div>
            <div style={{ color: 'var(--text-3)' }}>{new Date(i.createdAt).toLocaleString()}</div>
          </div>
          {(i.txHash || i.payerAddress) && (
            <div style={{ color: 'var(--text-3)', fontSize: 12, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {i.payerAddress && <span className="mono">from {i.payerAddress.slice(0, 8)}…{i.payerAddress.slice(-4)}</span>}
              {i.txHash && (
                <a className="mono" href={`${EXPLORER_TX[i.chain] ?? ''}${i.txHash}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                  tx {i.txHash.slice(0, 10)}… ↗
                </a>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
