import { PlayRunError } from '../../shared/errors'
import type { LlmSettings } from '../../shared/types'
import { parseExplanation } from './explanation'
import { TEST_PROMPT, TIMEOUT_MS, type Provider, type ProviderDeps } from './provider'
import { ProviderError, serverDetail } from './provider-error'

type Completion = {
  model?: string
  choices?: { message?: { content?: unknown; refusal?: unknown }; finish_reason?: string }[]
  error?: { message?: unknown }
}

/** Chat Completions, which OpenAI, Ollama and many gateways speak. */
export function createOpenAiProvider(
  settings: LlmSettings,
  apiKey: string | null,
  deps: ProviderDeps
): Provider {
  if (!settings.baseUrl) {
    throw new PlayRunError('LLM_NOT_CONFIGURED', 'Add a server URL in explanation settings.')
  }
  const url = `${settings.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const { host } = new URL(url)
  const send = deps.fetch ?? fetch

  async function post(
    messages: { role: string; content: string }[],
    signal: AbortSignal
  ): Promise<Completion> {
    let response: Response
    let body: Completion
    try {
      response = await send(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(apiKey && { authorization: `Bearer ${apiKey}` })
        },
        body: JSON.stringify({ model: settings.model, stream: false, messages }),
        // A redirect would send the data somewhere the user did not choose.
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
      })
      body = ((await response.json().catch(() => null)) ?? {}) as Completion
    } catch {
      signal.throwIfAborted()
      throw new ProviderError(`Could not reach ${host}.`, true)
    }
    signal.throwIfAborted()
    if (!response.ok) {
      const detail = serverDetail(body.error?.message, apiKey)
      throw new ProviderError(`${host} answered ${response.status}. ${detail}`.trim(), true)
    }
    if (!body.choices?.length) {
      throw new ProviderError(`${host} did not answer like a chat completions server.`, true)
    }
    return body
  }

  return {
    async explain(system, user, signal) {
      const body = await post(
        [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        signal
      )
      const [{ message, finish_reason }] = body.choices!
      if (message?.refusal || finish_reason === 'content_filter') {
        throw new ProviderError('The model declined to explain this failure.', false)
      }
      if (finish_reason === 'length') {
        throw new ProviderError('The answer was cut off before it finished.', false)
      }
      try {
        return {
          explanation: parseExplanation(String(message?.content ?? '')),
          model: body.model ?? settings.model
        }
      } catch (error) {
        throw new ProviderError((error as Error).message, false)
      }
    },

    async test(signal) {
      await post([{ role: 'user', content: TEST_PROMPT }], signal)
    }
  }
}
