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

export interface ResolveCallerOptions {
  /** 'verdict' (default) = tiny JSON verdict; 'insight' = long-form report. */
  task?: 'verdict' | 'insight';
  /** Schema for the anthropic path when task = 'insight'. */
  insightSchema?: Record<string, unknown> | null;
}

function cacheKey(cfg: JudgeProviderConfig, task: string): string {
  // Enough of the key to distinguish rotations without holding it whole.
  const keyTag = `${cfg.apiKey.length}:${cfg.apiKey.slice(0, 6)}:${cfg.apiKey.slice(-4)}`;
  return [task, cfg.provider, cfg.model, cfg.baseUrl ?? '', keyTag].join('|');
}

export function resolveCaller(
  cfg: JudgeProviderConfig,
  opts: ResolveCallerOptions = {},
): ModelCaller {
  const task = opts.task ?? 'verdict';
  const key = cacheKey(cfg, task);
  const cached = callerCache.get(key);
  if (cached) return cached;

  const maxTokens = task === 'insight' ? 1500 : 256;
  const meta = PROVIDERS[cfg.provider];
  let caller: ModelCaller;
  if (meta.protocol === 'anthropic') {
    caller = createAnthropicCaller({
      apiKey: cfg.apiKey,
      model: cfg.model,
      maxTokens,
      ...(task === 'insight' ? { jsonSchema: opts.insightSchema ?? null } : {}),
    });
  } else {
    const baseUrl = cfg.baseUrl?.trim() || meta.baseUrl;
    if (!baseUrl) throw new Error(`Provider ${cfg.provider} requires a base URL.`);
    caller = createOpenAICompatCaller({
      baseUrl,
      apiKey: cfg.apiKey,
      model: cfg.model,
      maxTokens,
    });
  }

  if (callerCache.size > 500) callerCache.clear();
  callerCache.set(key, caller);
  return caller;
}
