'use client';

/**
 * Crypto checkout — pick plan + period + network, optionally apply a promo, then
 * pay the shown stablecoin amount to the project wallet and submit the tx hash.
 * The server verifies the transfer on-chain and grants access.
 */

import { useState } from 'react';
import QRCode from 'react-qr-code';

type Plan = 'community' | 'pro';
type Period = 'monthly' | 'annual';
type Chain = 'ethereum' | 'bsc';

const MONTHLY: Record<Plan, number> = { community: 19, pro: 49 };
const price = (plan: Plan, period: Period) => (period === 'annual' ? MONTHLY[plan] * 10 : MONTHLY[plan]);

const CHAINS: Record<Chain, { label: string; token: string }> = {
  ethereum: { label: 'Ethereum', token: 'USDC' },
  bsc: { label: 'BNB Smart Chain (BSC)', token: 'USDT' },
};

const CHAIN_UI: Record<Chain, { color: string; explorerAddr: string; explorer: string }> = {
  ethereum: { color: '#627EEA', explorerAddr: 'https://etherscan.io/address/', explorer: 'Etherscan' },
  bsc: { color: '#F0B90B', explorerAddr: 'https://bscscan.com/address/', explorer: 'BscScan' },
};

interface Invoice {
  invoiceId: string;
  chain: Chain;
  chainLabel: string;
  token: string;
  toAddress: string;
  amountUsd: string;
  amountToken: string;
  discountUsd: string;
  periodDays: number;
  expiresAt: string;
}

const SUPPORT_X = 'https://x.com/ilhanEdu';

const NEXT_TIER: Record<string, Plan> = { free: 'community', community: 'pro', pro: 'pro' };

export function CryptoCheckout({ serverId, currentPlan = 'free' }: { serverId: string; currentPlan?: string }) {
  // Default to the buyer's upgrade target (or renew if already on the top plan).
  const [plan, setPlan] = useState<Plan>(NEXT_TIER[currentPlan] ?? 'community');
  const [period, setPeriod] = useState<Period>('monthly');
  const [chain, setChain] = useState<Chain>('bsc');
  const [promo, setPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [txHash, setTxHash] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Changing any plan/network/period choice invalidates a generated invoice, so
  // reset it — this prevents the card from showing one network while the invoice
  // was created for another.
  const pickPlan = (p: Plan) => { setPlan(p); setInvoice(null); setError(null); };
  const pickPeriod = (p: Period) => { setPeriod(p); setInvoice(null); setError(null); };
  const pickChain = (c: Chain) => { setChain(c); setInvoice(null); setError(null); };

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
      else if (d.freeActivated) {
        const until = d.currentPeriodEnd ? new Date(d.currentPeriodEnd).toLocaleDateString() : '';
        setDone(`Promo applied — ${d.plan} plan activated free, active until ${until}.`);
      } else setInvoice(d as Invoice);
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
          <div onClick={() => pickPlan('community')} style={tab(plan === 'community')}>
            Community{currentPlan === 'community' && ' · current'}
          </div>
          <div onClick={() => pickPlan('pro')} style={tab(plan === 'pro')}>
            Pro{currentPlan === 'pro' && ' · current'}
          </div>
        </div>
        {currentPlan !== 'free' && (
          <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>
            {plan === currentPlan ? 'Paying again extends your current plan.' : `Upgrading from ${currentPlan} → ${plan}.`}
          </div>
        )}
      </div>

      {/* Period */}
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>Billing period</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div onClick={() => pickPeriod('monthly')} style={tab(period === 'monthly')}>Monthly</div>
          <div onClick={() => pickPeriod('annual')} style={tab(period === 'annual')}>Annual · 2 months free</div>
        </div>
      </div>

      {/* Network */}
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>Network</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div onClick={() => pickChain('ethereum')} style={tab(chain === 'ethereum')}>USDC · Ethereum</div>
          <div onClick={() => pickChain('bsc')} style={tab(chain === 'bsc')}>USDT · BSC</div>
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
        <PaymentPanel
          invoice={invoice}
          txHash={txHash}
          setTxHash={setTxHash}
          busy={busy}
          onVerify={verify}
          copy={copy}
          copied={copied}
        />
      )}
    </div>
  );
}

function PaymentPanel({
  invoice, txHash, setTxHash, busy, onVerify, copy, copied,
}: {
  invoice: Invoice; txHash: string;
  setTxHash: (v: string) => void; busy: boolean; onVerify: () => void;
  copy: (text: string, key: string) => void; copied: string | null;
}) {
  // Drive every visual from the INVOICE's chain (not the live selector) so the
  // card can never show one network while the invoice is for another.
  const chain = invoice.chain;
  const ui = CHAIN_UI[chain];
  const accent = ui.color;
  const addr = invoice.toAddress;
  const glow = `color-mix(in oklab, ${accent} 22%, transparent)`;

  return (
    <div
      style={{
        display: 'flex', flexDirection: 'column', gap: 16, marginTop: 4,
        borderRadius: 16, padding: 18,
        border: `1px solid color-mix(in oklab, ${accent} 45%, var(--border))`,
        background: `radial-gradient(120% 120% at 50% -10%, ${glow}, transparent 60%), color-mix(in oklab, var(--bg) 60%, #0b0d12)`,
        boxShadow: `0 0 40px -12px ${glow}`,
      }}
    >
      {/* header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <ChainBadge chain={chain} accent={accent} size={28} />
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            Pay <span style={{ color: accent }}>{invoice.amountToken} {invoice.token}</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>on {invoice.chainLabel}</div>
        </div>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 11, fontWeight: 600, color: accent, border: `1px solid ${accent}`, borderRadius: 999, padding: '3px 10px' }}>
          {invoice.token}
        </span>
      </div>

      {/* QR */}
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <div style={{ position: 'relative', background: '#fff', padding: 14, borderRadius: 14, lineHeight: 0, boxShadow: `0 0 0 1px color-mix(in oklab, ${accent} 30%, transparent)` }}>
          <QRCode value={addr} size={168} level="H" bgColor="#ffffff" fgColor="#0b0d12" />
          <div
            style={{
              position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
              width: 40, height: 40, borderRadius: 11, background: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 1px 6px rgba(0,0,0,0.25)',
            }}
          >
            <ChainBadge chain={chain} accent={accent} size={30} />
          </div>
        </div>
      </div>
      <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-3)', marginTop: -6 }}>
        Scan with your wallet, or copy the details below
      </div>

      {/* amount */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 12, padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 2 }}>Amount</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{invoice.amountToken} <span style={{ fontSize: 13, color: 'var(--text-3)' }}>{invoice.token}</span></div>
        </div>
        <CopyButton onClick={() => copy(invoice.amountToken, 'amt')} done={copied === 'amt'} accent={accent} />
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: -8 }}>
        Send this <b style={{ color: 'var(--text-2)' }}>exact</b> amount — the trailing digits are a unique tag that lets us match your payment automatically. A different amount won&apos;t verify.
      </div>

      {/* address */}
      <div style={{ borderRadius: 12, padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Recipient address</div>
          <a href={`${ui.explorerAddr}${addr}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, color: accent, textDecoration: 'none' }}>
            View on {ui.explorer} ↗
          </a>
        </div>
        <div className="mono" style={{ fontSize: 13, wordBreak: 'break-all', letterSpacing: 0.2 }}>
          <span style={{ color: accent }}>{addr.slice(0, 6)}</span>
          <span style={{ color: 'var(--text-3)' }}>{addr.slice(6, -4)}</span>
          <span style={{ color: accent }}>{addr.slice(-4)}</span>
        </div>
        <CopyButton onClick={() => copy(addr, 'addr')} done={copied === 'addr'} accent={accent} full label="Copy address" />
      </div>

      <div style={{ fontSize: 12, color: 'var(--warn)', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
        <span>⚠</span>
        <span>Send only <b>{invoice.token}</b> on <b>{invoice.chainLabel}</b>. Wrong token or network = lost funds.</span>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: -8 }}>Invoice valid until {new Date(invoice.expiresAt).toLocaleTimeString()}.</div>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>After paying, paste the transaction hash:</div>
        <input
          value={txHash}
          onChange={(e) => setTxHash(e.target.value)}
          placeholder="0x…"
          style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 13, fontFamily: 'monospace', boxSizing: 'border-box' }}
        />
        <button className="btn btn-primary" disabled={busy || !txHash.trim()} onClick={onVerify} style={{ width: '100%', marginTop: 10 }}>
          {busy ? 'Verifying on-chain…' : "I've paid — verify & activate"}
        </button>
        <a
          href={`${SUPPORT_X}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: 'block', textAlign: 'center', marginTop: 10, fontSize: 12, color: 'var(--text-3)', textDecoration: 'none' }}
        >
          Auto-verify not working? <span style={{ color: accent }}>Verify manually with support on X ↗</span>
        </a>
      </div>
    </div>
  );
}

function CopyButton({ onClick, done, accent, full, label }: { onClick: () => void; done: boolean; accent: string; full?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
        fontSize: 12, fontWeight: 600, cursor: 'pointer',
        padding: full ? '8px 0' : '7px 12px', width: full ? '100%' : undefined,
        borderRadius: 9, border: `1px solid ${done ? 'var(--good)' : 'color-mix(in oklab, ' + accent + ' 40%, var(--border))'}`,
        background: done ? 'color-mix(in oklab, var(--good) 14%, transparent)' : 'transparent',
        color: done ? 'var(--good)' : 'var(--text)',
      }}
    >
      <CopyIcon /> {done ? 'Copied' : label ?? 'Copy'}
    </button>
  );
}

function CopyIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function ChainBadge({ chain, accent, size }: { chain: Chain; accent: string; size: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: chain === 'bsc' ? accent : `linear-gradient(135deg, ${accent}, #b3c0ff)`, flex: 'none' }}>
      {chain === 'ethereum' ? (
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 256 417" fill="#fff">
          <path d="M127.96 0L125.2 9.36v275.46l2.76 2.75 127.94-75.64z" opacity="0.9" />
          <path d="M127.96 0L0 211.93l127.96 75.64V154.16z" />
          <path d="M127.96 312.19l-1.55 1.89v98.13l1.55 4.53 128.02-180.32z" opacity="0.9" />
          <path d="M127.96 416.74V312.19L0 235.69z" />
        </svg>
      ) : (
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="#fff">
          <path d="M12 2l2.6 2.6L9.2 10 6.6 7.4 12 2zm5.4 5.4L20 10l-2.6 2.6L14.8 10l2.6-2.6zM6.6 7.4L9.2 10l-2.6 2.6L4 10l2.6-2.6zM12 12.8l2.6 2.6L12 18l-2.6-2.6L12 12.8zm0-2.2L9.4 8 12 5.4 14.6 8 12 10.6z" />
        </svg>
      )}
    </span>
  );
}
