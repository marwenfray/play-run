import type { LlmProviderId } from './types'

/** Whether a provider needs an API key. */
export type KeyNeed = 'required' | 'none' | 'optional'

/** Fills the model form, so adding a common model is picking rather than typing. */
export type ModelPreset = {
  id: string
  label: string
  provider: LlmProviderId
  /** null for Anthropic (fixed server) and Custom (typed by the user). */
  baseUrl: string | null
  key: KeyNeed
  /** Suggestions only: any model name can be typed. */
  models: string[]
}

// Model names were taken from each provider's models page on 2026-12-13. They go
// stale, which is why the form always accepts a typed name.
export const MODEL_PRESETS: readonly ModelPreset[] = [
  {
    id: 'anthropic',
    label: 'Anthropic',
    provider: 'anthropic',
    baseUrl: null,
    key: 'required',
    models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']
  },
  {
    // https://developers.openai.com/api/docs/models
    id: 'openai',
    label: 'OpenAI',
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    key: 'required',
    models: ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna']
  },
  {
    // https://api-docs.deepseek.com/quick_start/pricing
    id: 'deepseek',
    label: 'DeepSeek',
    provider: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    key: 'required',
    models: ['deepseek-flash', 'deepseek-v4-pro']
  },
  {
    // https://aistudio.google.com/docs/models
    id: 'gemini',
    label: 'Google Gemini',
    provider: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    key: 'required',
    models: ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.8-flash']
  },
  {
    // The models page does not show API ids for current models; type the name.
    id: 'mistral',
    label: 'Mistral',
    provider: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    key: 'required',
    models: []
  },
  {
    // https://console.groq.com/docs/models
    id: 'groq',
    label: 'Groq',
    provider: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    key: 'required',
    models: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b'
    ]
  },
  {
    // https://openrouter.ai/models
    id: 'openrouter',
    label: 'OpenRouter',
    provider: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    key: 'required',
    models: [
      'anthropic/claude-sonnet-5.5',
      'anthropic/claude-haiku-5.5',
      'openai/gpt-6.2-sol',
      'google/gemini-3.8-flash'
    ]
  },
  {
    // https://ollama.com/library: whichever models have been pulled.
    id: 'ollama',
    label: 'Ollama (this computer)',
    provider: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    key: 'none',
    models: ['llama3.1', 'llama3.2', 'qwen2.5', 'deepseek-r1']
  },
  {
    // Whichever model is loaded in LM Studio.
    id: 'lmstudio',
    label: 'LM Studio (this computer)',
    provider: 'openai',
    baseUrl: 'http://localhost:1234/v1',
    key: 'none',
    models: []
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    provider: 'openai',
    baseUrl: null,
    key: 'optional',
    models: []
  }
]

export const presetById = (id: string): ModelPreset | undefined =>
  MODEL_PRESETS.find((preset) => preset.id === id)
