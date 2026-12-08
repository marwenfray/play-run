import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { PlayRunError } from '../../shared/errors'
import type { LlmSettings } from '../../shared/types'
import { explanationWireSchema, parseExplanation } from './explanation'
import { TEST_PROMPT, TIMEOUT_MS, type Provider, type ProviderDeps } from './provider'
import { ProviderError, serverDetail } from './provider-error'

const BASE_URL = 'https://api.anthropic.com'
const DEFAULT_MODEL = 'claude-opus-5-5'

// The SDK also reads ANTHROPIC_CUSTOM_HEADERS, so only its own headers get through.
const ALLOWED_HEADER = /^(accept|content-type|user-agent|anthropic-version|anthropic-beta|x-stainless-.+)$/

function onlyOurHeaders(send: typeof fetch, apiKey: string): typeof fetch {
  return (url, init) => {
    const headers = new Headers()
    new Headers(init?.headers).forEach((value, name) => {
      if (ALLOWED_HEADER.test(name)) headers.set(name, value)
    })
    headers.set('x-api-key', apiKey)
    return send(url, { ...init, headers, redirect: 'error' })
  }
}

export function createAnthropicProvider(
  settings: LlmSettings,
  apiKey: string | null,
  deps: ProviderDeps
): Provider {
  if (!apiKey) {
    throw new PlayRunError('LLM_NOT_CONFIGURED', 'Add an Anthropic API key in explanation settings.')
  }
  // Key and address are given, so nothing is taken from the environment or local profiles.
  const client = new Anthropic({
    apiKey,
    baseURL: BASE_URL,
    maxRetries: 2,
    timeout: TIMEOUT_MS,
    logLevel: 'off',
    fetch: onlyOurHeaders(deps.fetch ?? fetch, apiKey)
  })

  async function call<T>(signal: AbortSignal, request: () => Promise<T>): Promise<T> {
    try {
      return await request()
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof Anthropic.APIConnectionError) {
        throw new ProviderError('Could not reach api.anthropic.com.', true)
      }
      if (error instanceof Anthropic.AuthenticationError) {
        throw new ProviderError('Anthropic rejected the API key.', true)
      }
      if (error instanceof Anthropic.APIError) {
        const detail = serverDetail(error.message, apiKey)
        throw new ProviderError(`Anthropic refused the request: ${detail}`, true)
      }
      throw error
    }
  }

  return {
    async explain(system, user, signal) {
      const isDefault = settings.model === DEFAULT_MODEL
      const response = await call(signal, () =>
        client.beta.messages.create(
          {
            model: settings.model,
            max_tokens: 16000,
            system,
            messages: [{ role: 'user', content: user }],
            output_config: {
              format: betaZodOutputFormat(explanationWireSchema),
              ...(isDefault && { effort: 'medium' as const })
            },
            // Lets another model answer if this one declines.
            ...(isDefault && {
              betas: ['server-side-fallback-2026-07-01'],
              fallbacks: 'default' as const
            })
          },
          { signal }
        )
      )
      if (response.stop_reason === 'refusal') {
        throw new ProviderError('The model declined to explain this failure.', false)
      }
      if (response.stop_reason === 'max_tokens') {
        throw new ProviderError('The answer was cut off before it finished.', false)
      }
      const text = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
      try {
        return { explanation: parseExplanation(text), model: response.model }
      } catch (error) {
        throw new ProviderError((error as Error).message, false)
      }
    },

    async test(signal) {
      await call(signal, () =>
        client.beta.messages.create(
          {
            model: settings.model,
            max_tokens: 1024,
            messages: [{ role: 'user', content: TEST_PROMPT }]
          },
          { signal }
        )
      )
    }
  }
}
