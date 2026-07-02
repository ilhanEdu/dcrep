'use client';

/**
 * "Teach your brain" — the admin's plain-English judge configuration.
 * No prompts, no jargon: a sentence, some chips, two text boxes, and an
 * optional bring-your-own-key provider picker (free tiers welcome).
 */

import { useState, useTransition } from 'react';
import { PROVIDERS, type ProviderId } from '@dcrep/ai-judge/providers';
import type { SaveBrainInput } from './actions';

const VALUE_CHIPS: { key: string; label: string }[] = [
  { key: 'helpful_answers', label: '🤝 Helpful answers' },
  { key: 'deep_discussion', label: '💬 Deep discussion' },
  { key: 'research_sources', label: '🔬 Research & sources' },
  { key: 'humor_culture', label: '😄 Humor & culture' },
  { key: 'support_kindness', label: '💛 Support & kindness' },
  { key: 'builds_code', label: '🔨 Builds & code' },
  { key: 'creativity', label: '🎨 Creativity' },
];

const PRESETS: Record<string, Partial<FormState>> = {
  crypto: {
    about: 'A crypto/web3 community for trading, research, and building.',
    values: ['helpful_answers', 'research_sources', 'deep_discussion'],
    neverRewarded: 'price hype, "wen moon" spam, referral links, shilling without reasoning',
    knowledge: 'Chart analysis with reasoning is valued. Warning others about risks and scams is high quality.',
  },
  dev: {
    about: 'A developer community for support, code review, and building together.',
    values: ['helpful_answers', 'builds_code', 'research_sources'],
    neverRewarded: 'unexplained code dumps, "+1"/"same issue" posts, answers that just link Google',
    knowledge: 'A short correct answer with a code snippet beats a long vague one. Reproducible examples are gold.',
  },
};

interface FormState {
  about: string;
  values: string[];
  neverRewarded: string;
  knowledge: string;
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
}

const input: React.CSSProperties = {
  padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)',
  background: 'transparent', color: 'var(--text)', fontSize: 14, width: '100%',
};

export function BrainForm({
  serverId,
  initial,
  hasStoredKey,
  save,
}: {
  serverId: string;
  initial: Omit<FormState, 'apiKey'>;
  hasStoredKey: boolean;
  save: (serverId: string, input: SaveBrainInput) => Promise<{ error?: string }>;
}) {
  const [f, setF] = useState<FormState>({ ...initial, apiKey: '' });
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const providerMeta = f.provider !== 'platform' ? PROVIDERS[f.provider as ProviderId] : null;
  const byok = f.provider !== 'platform';

  const set = (patch: Partial<FormState>) => { setF({ ...f, ...patch }); setSaved(false); };

  const toggleValue = (key: string) =>
    set({
      values: f.values.includes(key)
        ? f.values.filter((v) => v !== key)
        : f.values.length < 4 ? [...f.values, key] : f.values,
    });

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await save(serverId, { ...f, clearKey: false });
      if (res.error) setError(res.error);
      else { setSaved(true); setF({ ...f, apiKey: '' }); }
    });

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="row-between">
        <div className="eyebrow">Teach your brain</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="chip chip-muted" onClick={() => set(PRESETS.crypto as Partial<FormState>)}>Crypto preset</button>
          <button type="button" className="chip chip-muted" onClick={() => set(PRESETS.dev as Partial<FormState>)}>Dev preset</button>
        </div>
      </div>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>What is this server about?</span>
        <input style={input} maxLength={300} placeholder="e.g. Support server for the Foo SDK"
          value={f.about} onChange={(e) => set({ about: e.target.value })} />
      </label>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>What do you value? <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(pick up to 4)</span></span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {VALUE_CHIPS.map((c) => (
            <button key={c.key} type="button" onClick={() => toggleValue(c.key)}
              className="chip" style={{
                cursor: 'pointer',
                background: f.values.includes(c.key) ? 'color-mix(in oklab, var(--accent-2) 22%, transparent)' : 'var(--surface-2)',
                color: f.values.includes(c.key) ? 'var(--accent-2)' : 'var(--text-2)',
                border: '1px solid var(--border)',
              }}>{c.label}</button>
          ))}
        </div>
      </div>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>What should never earn points? <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span></span>
        <input style={input} maxLength={500} placeholder="e.g. referral links, price hype"
          value={f.neverRewarded} onChange={(e) => set({ neverRewarded: e.target.value })} />
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Anything the AI should know? <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(slang, culture, inside context)</span></span>
        <textarea style={{ ...input, minHeight: 70, resize: 'vertical' }} maxLength={2000}
          placeholder={'e.g. "gm" posts are culture here, not spam. ‘ship it’ means approve.'}
          value={f.knowledge} onChange={(e) => set({ knowledge: e.target.value })} />
      </label>

      {/* ── AI provider (BYOK) ─────────────────────────────── */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <span style={{ fontSize: 13, fontWeight: 600 }}>AI judge provider</span>
          <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 3, lineHeight: 1.5 }}>
            Use dcRep&apos;s built-in judge, or bring your own API key from any provider — including
            free tiers (Groq, Gemini, OpenRouter) or a self-hosted model. Your key is encrypted and
            only ever used to score messages in this server.
          </div>
        </div>
        <select style={{ ...input, maxWidth: 340 }} value={f.provider}
          onChange={(e) => {
            const p = e.target.value;
            const meta = p !== 'platform' ? PROVIDERS[p as ProviderId] : null;
            set({ provider: p, model: meta?.suggestedModels[0] ?? '', baseUrl: meta?.baseUrl ?? '' });
          }}>
          <option value="platform">dcRep default (recommended)</option>
          {Object.values(PROVIDERS).map((p) => (
            <option key={p.id} value={p.id}>{p.label}{p.freeTier ? ' · free tier' : ''}</option>
          ))}
        </select>

        {byok && providerMeta && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>Model</span>
              <input style={input} list={`models-${providerMeta.id}`} placeholder={providerMeta.suggestedModels[0] ?? 'model id'}
                value={f.model} onChange={(e) => set({ model: e.target.value })} />
              <datalist id={`models-${providerMeta.id}`}>
                {providerMeta.suggestedModels.map((m) => <option key={m} value={m} />)}
              </datalist>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>API key {hasStoredKey && <span style={{ color: 'var(--good)', fontWeight: 400 }}>· saved ✓</span>}</span>
              <input style={input} type="password" autoComplete="off"
                placeholder={hasStoredKey ? 'leave blank to keep current key' : 'paste your API key'}
                value={f.apiKey} onChange={(e) => set({ apiKey: e.target.value })} />
            </label>
            {(providerMeta.id === 'custom' || providerMeta.id === 'ollama') && (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>Base URL</span>
                <input style={input} placeholder="https://your-endpoint/v1"
                  value={f.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} />
              </label>
            )}
          </div>
        )}
      </div>

      {error && <div style={{ fontSize: 13, color: 'var(--bad)' }}>{error}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button className="btn btn-primary" disabled={busy} onClick={submit} style={{ padding: '10px 22px' }}>
          {busy ? 'Saving…' : 'Save brain'}
        </button>
        {saved && <span style={{ fontSize: 13, color: 'var(--good)' }}>Saved — new judgments use this immediately.</span>}
      </div>
    </div>
  );
}
