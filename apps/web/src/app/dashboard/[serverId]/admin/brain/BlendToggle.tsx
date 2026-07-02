'use client';

import { useState, useTransition } from 'react';

/**
 * The blend flip — AI scores only start moving ranks after the server passes
 * its own eval gate (enough taught examples + AI/admin agreement).
 */
export function BlendToggle({
  serverId,
  enabled,
  manualExamples,
  compared,
  agreed,
  gate,
  setBlend,
}: {
  serverId: string;
  enabled: boolean;
  manualExamples: number;
  compared: number;
  agreed: number;
  gate: { minExamples: number; minCompared: number; minAgreement: number };
  setBlend: (serverId: string, enabled: boolean) => Promise<{ error?: string }>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const rate = compared > 0 ? agreed / compared : 0;
  const gatePassed =
    manualExamples >= gate.minExamples && compared >= gate.minCompared && rate >= gate.minAgreement;

  const toggle = () =>
    start(async () => {
      setError(null);
      const res = await setBlend(serverId, !enabled);
      if (res.error) setError(res.error);
      else window.location.reload();
    });

  return (
    <section className="card" style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="row-between">
        <div className="eyebrow">Live scoring (the blend)</div>
        <span className="chip" style={{
          background: enabled ? 'color-mix(in oklab, var(--good) 18%, transparent)' : 'var(--surface-2)',
          color: enabled ? 'var(--good)' : 'var(--text-3)',
        }}>{enabled ? 'ON — AI affects ranks' : 'OFF — shadow mode'}</span>
      </div>

      <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: 0, lineHeight: 1.55 }}>
        While off, the AI judges silently and nothing changes for members. Turn it on and message
        quality becomes <b>30% rules + 70% AI</b>. It unlocks only after the AI has proven it judges
        like you do:
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <GateStat ok={manualExamples >= gate.minExamples} value={`${manualExamples}/${gate.minExamples}`} label="examples taught" />
        <GateStat ok={compared >= gate.minCompared} value={`${compared}/${gate.minCompared}`} label="verdicts compared" />
        <GateStat ok={compared >= gate.minCompared && rate >= gate.minAgreement}
          value={compared > 0 ? `${Math.round(rate * 100)}%` : '—'}
          label={`agreement (need ${Math.round(gate.minAgreement * 100)}%)`} />
      </div>

      {error && <div style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</div>}
      <div>
        <button
          className={enabled ? 'btn' : 'btn btn-primary'}
          style={{ padding: '10px 22px', ...(enabled ? { border: '1px solid var(--border)' } : {}) }}
          disabled={busy || (!enabled && !gatePassed)}
          onClick={toggle}
          title={!enabled && !gatePassed ? 'Pass the three checks above first' : undefined}
        >
          {busy ? 'Saving…' : enabled ? 'Turn off (back to shadow mode)' : gatePassed ? 'Turn on live scoring' : '🔒 Locked until the gate passes'}
        </button>
      </div>
    </section>
  );
}

function GateStat({ ok, value, label }: { ok: boolean; value: string; label: string }) {
  return (
    <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--surface-2)', border: '1px solid var(--border)', textAlign: 'center' }}>
      <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: ok ? 'var(--good)' : 'var(--text-2)' }}>
        {ok ? '✓ ' : ''}{value}
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 3 }}>{label}</div>
    </div>
  );
}
