'use client';

/**
 * Server config editor (§5.13). Weights are bounded so the four components stay
 * meaningful; saving persists to the server config JSON via a server action.
 */

import { useState, useTransition } from 'react';
import type { SaveConfigInput } from '@dcrep/db';
import { Toggle } from '@/components/ui/Toggle';

const DEFAULT_WEIGHTS = { Q: 35, V: 30, I: 20, C: 15 };

export function ConfigForm({
  serverId,
  initial,
  save,
}: {
  serverId: string;
  initial: { weights: { Q: number; V: number; I: number; C: number }; decayPerDay: number; leaderboardPublic: boolean };
  save: (serverId: string, input: SaveConfigInput) => Promise<{ error?: string } | void>;
}) {
  const [weights, setWeights] = useState(initial.weights);
  const [decay, setDecay] = useState(initial.decayPerDay);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sum = weights.Q + weights.V + weights.I + weights.C;
  const valid = sum === 100;

  function setW(key: keyof typeof weights, v: number) {
    setWeights((w) => ({ ...w, [key]: v }));
    setSaved(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="card">
        <div className="eyebrow" style={{ marginBottom: 14 }}>Scoring weights</div>
        <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 0, marginBottom: 16 }}>
          The base score is a weighted blend of the four components. Weights must total 100.
          {' '}Default is Q35 / V30 / I20 / C15.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
          {(['Q', 'V', 'I', 'C'] as const).map((k) => (
            <div key={k}>
              <label>{({ Q: 'Quality', V: 'Validation', I: 'Impact', C: 'Consistency' } as const)[k]}</label>
              <input
                type="number"
                min={0}
                max={100}
                value={weights[k]}
                onChange={(e) => setW(k, Number(e.target.value))}
                style={{ marginTop: 6 }}
              />
            </div>
          ))}
        </div>
        <div style={{ fontSize: 12.5, marginTop: 10, color: valid ? 'var(--good)' : 'var(--bad)' }}>
          Total: {sum}{!valid && ' — must equal 100'}
        </div>
      </section>

      <section className="card">
        <div className="eyebrow" style={{ marginBottom: 14 }}>Score decay</div>
        <label>Points lost per inactive day (after a 14-day grace period)</label>
        <input
          type="number"
          min={1}
          max={5}
          value={decay}
          onChange={(e) => { setDecay(Number(e.target.value)); setSaved(false); }}
          style={{ marginTop: 6, maxWidth: 120 }}
        />
      </section>

      <section className="card">
        <div className="eyebrow" style={{ marginBottom: 6 }}>Visibility</div>
        <Toggle
          label="Public leaderboard"
          hint="Allow anyone to view this server's leaderboards."
          checked={initial.leaderboardPublic}
          onToggle={async (v) => { await save(serverId, { leaderboardPublic: v }); }}
        />
      </section>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button
          className="btn btn-primary"
          disabled={!valid || pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await save(serverId, { weights, decayPerDay: decay });
              if (res && res.error) setError(res.error);
              else setSaved(true);
            })
          }
        >
          {pending ? 'Saving…' : 'Save changes'}
        </button>
        {saved && <span style={{ fontSize: 13, color: 'var(--good)' }}>Saved.</span>}
        {error && <span style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</span>}
      </div>
    </div>
  );
}
