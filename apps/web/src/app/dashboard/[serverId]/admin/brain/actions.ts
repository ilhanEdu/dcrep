'use server';

/**
 * Brain admin actions — save the server's judge brain (incl. BYOK provider
 * config) and record teach-by-example verdicts from the judgments feed.
 */

import { revalidatePath } from 'next/cache';
import {
  addBrainExample,
  brainAgreementStats,
  contributionExcerptByHash,
  db,
  getServerBrain,
  setBlendEnabled,
  upsertServerBrain,
} from '@dcrep/db';
import { isProviderId, PROVIDERS } from '@dcrep/ai-judge/providers';
import { validateProviderBaseUrl } from '@dcrep/ai-judge';
import {
  credentialEncryptionAvailable,
  encryptCredential,
} from '@dcrep/shared/credentials';
import { requireAdmin } from '@/lib/session';
import { clampText } from '@/lib/security';

const VALUE_KEYS = new Set([
  'helpful_answers',
  'deep_discussion',
  'research_sources',
  'humor_culture',
  'support_kindness',
  'builds_code',
  'creativity',
]);

export interface SaveBrainInput {
  about: string;
  values: string[];
  neverRewarded: string;
  knowledge: string;
  provider: string;
  model: string;
  baseUrl: string;
  /** New API key to store; empty = keep the existing one. */
  apiKey: string;
  /** Explicitly wipe BYOK and return to the platform judge. */
  clearKey?: boolean;
}

export async function saveBrain(
  serverId: string,
  input: SaveBrainInput,
): Promise<{ error?: string }> {
  const access = await requireAdmin(serverId);

  const about = clampText(input.about, 300);
  const neverRewarded = clampText(input.neverRewarded, 500);
  const knowledge = clampText(input.knowledge, 2000);
  const values = (Array.isArray(input.values) ? input.values : [])
    .filter((v) => VALUE_KEYS.has(v))
    .slice(0, 4);

  // ── Provider config ─────────────────────────────────────────
  const provider = input.provider === 'platform' ? 'platform' : input.provider;
  let aiModel: string | null = null;
  let aiBaseUrl: string | null = null;
  let aiApiKeyEnc: string | null | undefined = undefined; // undefined = keep existing

  if (provider !== 'platform') {
    if (!isProviderId(provider)) return { error: 'Unknown provider.' };
    aiModel = clampText(input.model, 128);
    if (!aiModel) return { error: 'Pick or type a model for your provider.' };
    const meta = PROVIDERS[provider];
    const requestedBaseUrl = clampText(input.baseUrl, 300) || meta.baseUrl || '';
    if (meta.protocol === 'openai-compat' && !requestedBaseUrl)
      return { error: 'This provider needs a base URL.' };

    if (requestedBaseUrl) {
      // The base URL is fetched server-side, so an unvalidated one is an SSRF
      // primitive against our own network. Validate before it is ever stored.
      const checked = validateProviderBaseUrl(requestedBaseUrl);
      if (!checked.ok) return { error: checked.error };
      aiBaseUrl = checked.url!;
    }

    const newKey = input.apiKey?.trim();
    if (newKey) {
      if (!credentialEncryptionAvailable())
        return { error: 'Key storage is not configured on this deployment yet. Contact support.' };
      if (newKey.length > 400) return { error: 'That API key looks too long.' };
      aiApiKeyEnc = encryptCredential(newKey);
    }
  } else {
    aiApiKeyEnc = null; // back to platform → wipe any stored key
  }
  if (input.clearKey) aiApiKeyEnc = null;

  await upsertServerBrain(db, access.server.id, {
    about,
    values,
    neverRewarded,
    knowledge,
    aiProvider: provider,
    aiModel,
    aiBaseUrl,
    ...(aiApiKeyEnc !== undefined ? { aiApiKeyEnc } : {}),
  });

  revalidatePath(`/dashboard/${serverId}/admin/brain`);
  return {};
}

// ─── Share-codes ─────────────────────────────────────────────
// A share-code is a base64url JSON export of the brain's teachable parts —
// text fields + manually-taught examples. Never includes provider config or
// keys. Any admin can adopt one and edit on top.

interface ShareCodePayload {
  v: 1;
  about: string;
  values: string[];
  neverRewarded: string;
  knowledge: string;
  examples: { contentExcerpt: string; verdict: 'great' | 'ok' | 'junk'; adminNote: string | null }[];
}

export async function adoptBrainCode(
  serverId: string,
  code: string,
): Promise<{ error?: string }> {
  const access = await requireAdmin(serverId);

  let payload: ShareCodePayload;
  try {
    const raw = Buffer.from(code.trim().replace(/^dcrep-brain:/, ''), 'base64url').toString('utf8');
    payload = JSON.parse(raw) as ShareCodePayload;
    if (payload.v !== 1) throw new Error('version');
  } catch {
    return { error: "That doesn't look like a valid brain share code." };
  }

  const values = (Array.isArray(payload.values) ? payload.values : [])
    .filter((v) => VALUE_KEYS.has(v))
    .slice(0, 4);

  await upsertServerBrain(db, access.server.id, {
    about: clampText(payload.about, 300),
    values,
    neverRewarded: clampText(payload.neverRewarded, 500),
    knowledge: clampText(payload.knowledge, 2000),
    adoptedFrom: 'share-code',
  });

  const examples = (Array.isArray(payload.examples) ? payload.examples : []).slice(0, 20);
  for (const ex of examples) {
    if (!ex || typeof ex.contentExcerpt !== 'string' || !ex.contentExcerpt.trim()) continue;
    if (ex.verdict !== 'great' && ex.verdict !== 'ok' && ex.verdict !== 'junk') continue;
    await addBrainExample(db, {
      serverId: access.server.id,
      contentExcerpt: clampText(ex.contentExcerpt, 500),
      verdict: ex.verdict,
      adminNote: ex.adminNote ? clampText(ex.adminNote, 200) : null,
      source: 'manual',
    });
  }

  revalidatePath(`/dashboard/${serverId}/admin/brain`);
  return {};
}

export async function teachVerdict(
  serverId: string,
  contentHash: string,
  verdict: 'great' | 'junk',
  note?: string,
): Promise<{ error?: string }> {
  const access = await requireAdmin(serverId);
  if (!/^[0-9a-f]{16,64}$/i.test(contentHash)) return { error: 'Bad reference.' };

  // Excerpt comes from OUR database, never from the client.
  const excerpt = await contributionExcerptByHash(db, access.server.id, contentHash);
  if (!excerpt) return { error: 'That message is no longer available to teach from.' };

  await addBrainExample(db, {
    serverId: access.server.id,
    contentExcerpt: excerpt,
    contentHash,
    verdict,
    adminNote: note ? clampText(note, 200) : null,
    source: 'manual',
  });

  revalidatePath(`/dashboard/${serverId}/admin/brain`);
  return {};
}

// ─── Blend flip (§9 eval gate) ───────────────────────────────

/** Minimum manual teach clicks before the blend can be enabled. */
const GATE_MIN_EXAMPLES = 10;
/** Minimum AI-vs-admin agreement on compared messages. */
const GATE_MIN_AGREEMENT = 0.75;
/** Minimum compared pairs for the agreement number to mean anything. */
const GATE_MIN_COMPARED = 5;

export async function setBlend(
  serverId: string,
  enabled: boolean,
): Promise<{ error?: string }> {
  const access = await requireAdmin(serverId);

  if (enabled) {
    const [{ examples }, agreement] = await Promise.all([
      getServerBrain(db, access.server.id, 100),
      brainAgreementStats(db, access.server.id),
    ]);
    const manual = examples.filter((e) => e.source === 'manual').length;
    if (manual < GATE_MIN_EXAMPLES)
      return { error: `Teach at least ${GATE_MIN_EXAMPLES} examples first (you have ${manual}).` };
    if (agreement.compared < GATE_MIN_COMPARED)
      return {
        error: `Not enough overlap yet — react 👍/👎 to messages the AI has judged (${agreement.compared}/${GATE_MIN_COMPARED} compared).`,
      };
    const rate = agreement.agreed / agreement.compared;
    if (rate < GATE_MIN_AGREEMENT)
      return {
        error: `The AI only agrees with you ${Math.round(rate * 100)}% of the time (needs ${GATE_MIN_AGREEMENT * 100}%). Keep teaching, then try again.`,
      };
  }

  await setBlendEnabled(db, access.server.id, enabled);
  revalidatePath(`/dashboard/${serverId}/admin/brain`);
  return {};
}
