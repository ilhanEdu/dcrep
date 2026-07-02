'use server';

/**
 * Brain admin actions — save the server's judge brain (incl. BYOK provider
 * config) and record teach-by-example verdicts from the judgments feed.
 */

import { revalidatePath } from 'next/cache';
import {
  addBrainExample,
  contributionExcerptByHash,
  db,
  upsertServerBrain,
} from '@dcrep/db';
import { isProviderId, PROVIDERS } from '@dcrep/ai-judge/providers';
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
    aiBaseUrl = clampText(input.baseUrl, 300) || meta.baseUrl || null;
    if (meta.protocol === 'openai-compat' && !aiBaseUrl)
      return { error: 'This provider needs a base URL.' };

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
    verdict,
    adminNote: note ? clampText(note, 200) : null,
    source: 'manual',
  });

  revalidatePath(`/dashboard/${serverId}/admin/brain`);
  return {};
}
