/**
 * Provider registry — every judge-capable LLM provider dcRep speaks to.
 *
 * Two wire protocols cover the whole market:
 *  - 'anthropic'      → native Anthropic SDK (structured outputs)
 *  - everything else  → the de-facto OpenAI-compatible /chat/completions shape
 *
 * A server either rides the platform default (operator's key) or brings its
 * own key (BYOK) for any provider here — including genuinely free tiers
 * (Groq, Gemini free tier, OpenRouter free models, self-hosted Ollama).
 */

export type ProviderId =
  | 'anthropic'
  | 'openai'
  | 'google'
  | 'groq'
  | 'openrouter'
  | 'mistral'
  | 'deepseek'
  | 'together'
  | 'xai'
  | 'ollama'
  | 'custom';

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  /** 'anthropic' = native SDK; 'openai-compat' = OpenAI chat-completions shape. */
  protocol: 'anthropic' | 'openai-compat';
  /** Default base URL (OpenAI-compat only). Editable for 'custom' / 'ollama'. */
  baseUrl: string;
  /** Suggested cheap judge models, best-first (shown in the picker). */
  suggestedModels: string[];
  /** Whether this provider has a usable free tier for BYOK. */
  freeTier: boolean;
}

export const PROVIDERS: Record<ProviderId, ProviderMeta> = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    protocol: 'anthropic',
    baseUrl: '',
    suggestedModels: ['claude-haiku-4-5'],
    freeTier: false,
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    protocol: 'openai-compat',
    baseUrl: 'https://api.openai.com/v1',
    suggestedModels: ['gpt-4o-mini'],
    freeTier: false,
  },
  google: {
    id: 'google',
    label: 'Google (Gemini)',
    protocol: 'openai-compat',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    suggestedModels: ['gemini-2.0-flash'],
    freeTier: true,
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    protocol: 'openai-compat',
    baseUrl: 'https://api.groq.com/openai/v1',
    suggestedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    freeTier: true,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter (300+ models)',
    protocol: 'openai-compat',
    baseUrl: 'https://openrouter.ai/api/v1',
    suggestedModels: ['meta-llama/llama-3.3-70b-instruct'],
    freeTier: true,
  },
  mistral: {
    id: 'mistral',
    label: 'Mistral',
    protocol: 'openai-compat',
    baseUrl: 'https://api.mistral.ai/v1',
    suggestedModels: ['mistral-small-latest'],
    freeTier: true,
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    protocol: 'openai-compat',
    baseUrl: 'https://api.deepseek.com/v1',
    suggestedModels: ['deepseek-chat'],
    freeTier: false,
  },
  together: {
    id: 'together',
    label: 'Together AI',
    protocol: 'openai-compat',
    baseUrl: 'https://api.together.xyz/v1',
    suggestedModels: ['meta-llama/Llama-3.3-70B-Instruct-Turbo'],
    freeTier: false,
  },
  xai: {
    id: 'xai',
    label: 'xAI (Grok)',
    protocol: 'openai-compat',
    baseUrl: 'https://api.x.ai/v1',
    suggestedModels: ['grok-3-mini'],
    freeTier: false,
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (self-hosted)',
    protocol: 'openai-compat',
    baseUrl: 'http://localhost:11434/v1',
    suggestedModels: ['llama3.1'],
    freeTier: true,
  },
  custom: {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    protocol: 'openai-compat',
    baseUrl: '',
    suggestedModels: [],
    freeTier: false,
  },
};

export function isProviderId(v: unknown): v is ProviderId {
  return typeof v === 'string' && v in PROVIDERS;
}

/** A server's resolved judge configuration. */
export interface JudgeProviderConfig {
  provider: ProviderId;
  model: string;
  apiKey: string;
  /** Required for openai-compat; ignored for anthropic. */
  baseUrl?: string;
}
