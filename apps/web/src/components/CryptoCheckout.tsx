'use client';

/**
 * Crypto checkout — pick plan + period + network, optionally apply a promo, then
 * pay the shown stablecoin amount to the project wallet and submit the tx hash.
 * The server verifies the transfer on-chain and grants access.
 */

import { useState } from 'react';

type Plan = 'community' | 'pro';
type Period = 'monthly' | 'annual';
type Chain = 'ethereum' | 'bsc';

const MONTHLY: Record<Plan, number> = { community: 19, pro: 49 };
const price = (plan: Plan, period: Period) => (period === 'annual' ? MONTHLY[plan] * 10 : MONTHLY[plan]);

const CHAINS: Record<Chain, { label: string; token: string }> = {
  ethereum: { label: 'Ethereum', token: 'USDC' },
  bsc: { label: 'BNB Smart Chain (BSC)', token: 'USDT' },
};

interface Invoice {
  invoiceId: string;
  chainLabel: string;
  token: string;
  toAddress: string;
  amountUsd: string;
  amountToken: string;
  discountUsd: string;
  periodDays: number;
  expiresAt: string;
}

export function CryptoCheckout({ serverId }: { serverId: string }) {
  const [plan, setPlan] = useState<Plan>('community');
  const [period, setPeriod] = useState<Period>('monthly');
  const [chain, setChain] = useState<Chain>('ethereum');
  const [promo, setPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [txHash, setTxHash] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function applyPromo() {
    setPromoMsg(null);
    if (!promo.trim()) return;
    const res = await fetch('/api/billing/promo/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, period, code: promo.trim() }),
    });
    const d = await res.json();
    if (d.valid) {
      const bonus = d.bonusDays ? ` · +${d.bonusDays} bonus days` : '';
      setPromoMsg({ ok: true, text: `Applied: $${d.finalUsd} (saved $${d.discountUsd})${bonus}` });
    } else {
      setPromoMsg({ ok: false, text: d.error ?? 'Invalid code.' });
    }
  }

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/billing/crypto/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, plan, period, chain, promoCode: promo.trim() || undefined }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error ?? 'Could not create invoice.');
      else setInvoice(d as Invoice);
    } catch {
      setError('Network error.');
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!invoice || !txHash.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/billing/crypto/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId: invoice.invoiceId, txHash: txHash.trim() }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error ?? 'Verification failed.');
      else {
        const until = d.currentPeriodEnd ? new Date(d.currentPeriodEnd).toLocaleDateString() : '';
        setDone(`Payment confirmed — ${invoice ? plan : ''} plan active until ${until}.`);
      }
    } catch {
      setError('Network error.');
    } finally {
      setBusy(false);
    }
  }

  function copy(text: string, key: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    });
  }

  if (done) {
    return (
      <div className="card" style={{ borderColor: 'var(--good)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ color: 'var(--good)', fontWeight: 600 }}>✓ {done}</div>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Refresh</button>
      </div>
    );
  }

  const usd = price(plan, period);
  const tab = (active: boolean): React.CSSProperties => ({
    padding: '8px 14px', borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: 'pointer',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
    background: active ? 'color-mix(in oklab, var(--accent) 14%, transparent)' : 'transparent',
    color: active ? 'var(--text)' : 'var(--text-3)',
  });

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ fontWeight: 700, fontSize: 16 }}>Pay with crypto</div>

      {/* Plan */}
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>Plan</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div onClick={() => setPlan('community')} style={tab(plan === 'community')}>Community</div>
          <div onClick={() => setPlan('pro')} style={tab(plan === 'pro')}>Pro</div>
        </div>
      </div>

      {/* Period */}
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>Billing period</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div onClick={() => setPeriod('monthly')} style={tab(period === 'monthly')}>Monthly</div>
          <div onClick={() => setPeriod('annual')} style={tab(period === 'annual')}>Annual · 2 months free</div>
        </div>
      </div>

      {/* Network */}
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>Network</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div onClick={() => setChain('ethereum')} style={tab(chain === 'ethereum')}>USDC · Ethereum</div>
          <div onClick={() => setChain('bsc')} style={tab(chain === 'bsc')}>USDT · BSC</div>
        </div>
      </div>

      {/* Promo */}
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>Promo code (optional)</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={promo}
            onChange={(e) => setPromo(e.target.value)}
            placeholder="e.g. LAUNCH20"
            style={{ flex: 1, padding: '8px 12px', borderRadius: 9, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 13 }}
          />
          <button className="btn btn-ghost" type="button" onClick={applyPromo}>Apply</button>
        </div>
        {promoMsg && (
          <div style={{ fontSize: 12, marginTop: 6, color: promoMsg.ok ? 'var(--good)' : 'var(--bad)' }}>{promoMsg.text}</div>
        )}
      </div>

      <div style={{ fontSize: 14, color: 'var(--text-2)' }}>
        Total: <b className="mono" style={{ color: 'var(--text)' }}>${usd.toFixed(2)} {CHAINS[chain].token}</b>
        <span style={{ color: 'var(--text-3)' }}> · {period === 'annual' ? '365' : '30'} days{promoMsg?.ok ? ' (promo applied at checkout)' : ''}</span>
      </div>

      {error && <div style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</div>}

      {!invoice ? (
        <button className="btn btn-primary" disabled={busy} onClick={generate}>
          {busy ? 'Generating…' : 'Generate payment instructions'}
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
          <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
            Send exactly this amount on <b>{invoice.chainLabel}</b>:
          </div>
          <Row label="Amount" value={`${invoice.amountToken} ${invoice.token}`} onCopy={() => copy(invoice.amountToken, 'amt')} copied={copied === 'amt'} mono />
          <Row label="To address" value={invoice.toAddress} onCopy={() => copy(invoice.toAddress, 'addr')} copied={copied === 'addr'} mono />
          <div style={{ fontSize: 12, color: 'var(--warn)' }}>
            ⚠ Send only {invoice.token} on {invoice.chainLabel}. Sending another token or wrong network = lost funds.
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Invoice valid until {new Date(invoice.expiresAt).toLocaleTimeString()}.</div>

          <div style={{ marginTop: 4 }}>
            <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>After paying, paste the transaction hash:</div>
            <input
              value={txHash}
              onChange={(e) => setTxHash(e.target.value)}
              placeholder="0x…"
              style={{ width: '100%', padding: '8px 12px', borderRadius: 9, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 13, fontFamily: 'monospace' }}
            />
          </div>
          <button className="btn btn-primary" disabled={busy || !txHash.trim()} onClick={verify}>
            {busy ? 'Verifying on-chain…' : "I've paid — verify & activate"}
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, onCopy, copied, mono }: { label: string; value: string; onCopy: () => void; copied: boolean; mono?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between', background: 'var(--surface-2, rgba(255,255,255,0.03))', borderRadius: 9, padding: '8px 12px' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{label}</div>
        <div style={{ fontSize: 13, fontFamily: mono ? 'monospace' : undefined, color: 'var(--text)', wordBreak: 'break-all' }}>{value}</div>
      </div>
      <button className="btn btn-ghost" type="button" onClick={onCopy} style={{ flex: 'none' }}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
  );
}
