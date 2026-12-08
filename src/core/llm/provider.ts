import type { Explanation } from '../../shared/report'
import type { LlmSettings } from '../../shared/types'
import { createAnthropicProvider } from './anthropic'
import { createOpenAiProvider } from './openai-compatible'

export type Provider = {
  explain(
    system: string,
    user: string,
    signal: AbortSignal
  ): Promise<{ explanation: Explanation; model: string }>
  /** Sends a fixed prompt with no project data. */
  test(signal: AbortSignal): Promise<void>
}

export type ProviderDeps = { fetch?: typeof fetch }

export const TEST_PROMPT = 'Reply with the word OK.'
export const TIMEOUT_MS = 120_000

export function createProvider(
  settings: LlmSettings,
  apiKey: string | null,
  deps: ProviderDeps = {}
): Provider {
  return settings.provider === 'anthropic'
    ? createAnthropicProvider(settings, apiKey, deps)
    : createOpenAiProvider(settings, apiKey, deps)
}
