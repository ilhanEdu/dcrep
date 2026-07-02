/**
 * Config → ModelCaller resolution. Callers are cached per exact config so a
 * busy server doesn't rebuild an HTTP client per message; the cache key never
 * includes more of the API key than a fingerprint-safe slice.
 */

import { createAnthropicCaller } from './anthropic.js';
import { createOpenAICompatCaller } from './openai-compat.js';
import { PROVIDERS, type JudgeProviderConfig } from './providers.js';
import type { ModelCaller } from './types.js';

const callerCache = new Map<string, ModelCaller>();

function cacheKey(cfg: JudgeProviderConfig): string {
  // Enough of the key to distinguish rotations without holding it whole.
  const keyTag = `${cfg.apiKey.length}:${cfg.apiKey.slice(0, 6)}:${cfg.apiKey.slice(-4)}`;
  return [cfg.provider, cfg.model, cfg.baseUrl ?? '', keyTag].join('|');
}

export function resolveCaller(cfg: JudgeProviderConfig): ModelCaller {
  const key = cacheKey(cfg);
  const cached = callerCache.get(key);
  if (cached) return cached;

  const meta = PROVIDERS[cfg.provider];
  let caller: ModelCaller;
  if (meta.protocol === 'anthropic') {
    caller = createAnthropicCaller({ apiKey: cfg.apiKey, model: cfg.model });
  } else {
    const baseUrl = cfg.baseUrl?.trim() || meta.baseUrl;
    if (!baseUrl) throw new Error(`Provider ${cfg.provider} requires a base URL.`);
    caller = createOpenAICompatCaller({ baseUrl, apiKey: cfg.apiKey, model: cfg.model });
  }

  if (callerCache.size > 500) callerCache.clear();
  callerCache.set(key, caller);
  return caller;
}
