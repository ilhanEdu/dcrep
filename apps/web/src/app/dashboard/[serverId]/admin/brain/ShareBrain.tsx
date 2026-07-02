'use client';

import { useState, useTransition } from 'react';

const input: React.CSSProperties = {
  padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)',
  background: 'transparent', color: 'var(--text)', fontSize: 13, width: '100%',
  fontFamily: 'var(--font-mono)',
};

/** Export this brain as a share-code; adopt someone else's on top. */
export function ShareBrain({
  serverId,
  shareCode,
  adopt,
}: {
  serverId: string;
  shareCode: string;
  adopt: (serverId: string, code: string) => Promise<{ error?: string }>;
}) {
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const copy = async () => {
    await navigator.clipboard.writeText(shareCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const doAdopt = () =>
    start(async () => {
      setError(null);
      setResult(null);
      const res = await adopt(serverId, pasted);
      if (res.error) setError(res.error);
      else {
        setResult('Brain adopted — reloading…');
        setTimeout(() => window.location.reload(), 900);
      }
    });

  return (
    <section className="card" style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="eyebrow">Share this brain</div>
      <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: 0, lineHeight: 1.55 }}>
        A share code carries your quality definitions and taught examples — never your API key.
        Other server owners can adopt it and edit on top.
      </p>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <button className="btn btn-primary" style={{ padding: '9px 18px' }} onClick={copy}>
          {copied ? 'Copied ✓' : 'Copy share code'}
        </button>
        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{shareCode.length.toLocaleString()} chars</span>
      </div>

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Adopt a share code</span>
        <textarea style={{ ...input, minHeight: 56, resize: 'vertical' }}
          placeholder="dcrep-brain:..." value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button className="btn" disabled={busy || !pasted.trim()} onClick={doAdopt}
            style={{ padding: '9px 18px', border: '1px solid var(--border)' }}>
            {busy ? 'Adopting…' : 'Adopt brain'}
          </button>
          {result && <span style={{ fontSize: 13, color: 'var(--good)' }}>{result}</span>}
          {error && <span style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</span>}
        </div>
        <p style={{ fontSize: 11.5, color: 'var(--text-3)', margin: 0 }}>
          ⚠️ Adopting replaces your brain&apos;s text fields and adds its examples on top of yours.
        </p>
      </div>
    </section>
  );
}
