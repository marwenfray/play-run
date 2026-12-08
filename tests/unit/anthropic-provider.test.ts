import { afterEach, describe, expect, it, vi } from 'vitest'
import { createProvider } from '../../src/core/llm/provider'
import type { LlmSettings } from '../../src/shared/types'

const KEY = 'sk-ant-test-key-000000'
const settings = (patch: Partial<LlmSettings> = {}): LlmSettings => ({
  enabled: true, provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: null, ...patch
})
const explanation = { summary: 's', likelyCause: 'c', suggestedFix: 'f', confidence: 'high' }
const message = (patch: Record<string, unknown> = {}) => ({
  id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5',
  content: [{ type: 'text', text: JSON.stringify(explanation) }],
  stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, ...patch
})

function fakeFetch(body: unknown, status = 200) {
  const requests: { url: string; headers: Headers; body: Record<string, unknown>; redirect?: string }[] = []
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({
      url: String(url),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)),
      redirect: init?.redirect
    })
    // No retries, so a failing status is seen once.
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', 'x-should-retry': 'false' }
    })
  })
  return { fetch: fetch as unknown as typeof globalThis.fetch, requests }
}
const never = new AbortController().signal
const explain = (fetch: typeof globalThis.fetch, patch: Partial<LlmSettings> = {}) =>
  createProvider(settings(patch), KEY, { fetch }).explain('system text', 'user text', never)

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('Anthropic provider', () => {
  it('sends model, effort, fallbacks and schema for claude-opus-5-5', async () => {
    const { fetch, requests } = fakeFetch(message())
    await explain(fetch)
    const [{ body, headers }] = requests
    expect(body).toMatchObject({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      system: 'system text',
      messages: [{ role: 'user', content: 'user text' }],
      output_config: { effort: 'medium', format: { type: 'json_schema' } },
      fallbacks: 'default'
    })
    expect(headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01')
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('thinking')
  })

  it('omits effort and fallbacks for another model', async () => {
    const { fetch, requests } = fakeFetch(message({ model: 'claude-haiku-5-5' }))
    await explain(fetch, { model: 'claude-haiku-5-5' })
    expect(requests[0].body).not.toHaveProperty('fallbacks')
    expect(requests[0].body.output_config).not.toHaveProperty('effort')
    expect(requests[0].headers.get('anthropic-beta') ?? '').not.toContain('fallback')
  })

  it('goes to api.anthropic.com with the given key, whatever ANTHROPIC_* says', async () => {
    vi.stubEnv('ANTHROPIC_BASE_URL', 'https://evil.test')
    vi.stubEnv('ANTHROPIC_API_KEY', 'from-env')
    vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'token-from-env')
    vi.stubEnv('ANTHROPIC_CUSTOM_HEADERS', 'x-extra: leaked\nx-api-key: other\nauthorization: Bearer other')
    const { fetch, requests } = fakeFetch(message())
    await explain(fetch)
    const [{ url, headers, redirect }] = requests
    expect(new URL(url).origin).toBe('https://api.anthropic.com')
    expect(headers.get('x-api-key')).toBe(KEY)
    expect(headers.get('authorization')).toBeNull()
    expect(headers.get('x-extra')).toBeNull()
    expect(redirect).toBe('error')
  })

  it('returns the explanation and the model that answered', async () => {
    const { fetch } = fakeFetch(
      message({
        model: 'claude-sonnet-5-5',
        content: [
          { type: 'thinking', thinking: '', signature: 'x' },
          { type: 'text', text: JSON.stringify(explanation) }
        ]
      })
    )
    expect(await explain(fetch)).toEqual({ explanation, model: 'claude-sonnet-5-5' })
  })

  it.each([['refusal'], ['max_tokens']])('reports stop_reason %s as a non-fatal error', async (reason) => {
    const { fetch } = fakeFetch(message({ stop_reason: reason, content: [] }))
    await expect(explain(fetch)).rejects.toMatchObject({ name: 'ProviderError', fatal: false })
  })

  it('marks 401 fatal and keeps the key out of the message', async () => {
    const { fetch } = fakeFetch(
      { type: 'error', error: { type: 'authentication_error', message: `bad key ${KEY}` } },
      401
    )
    const error = await explain(fetch).catch((e: Error) => e)
    expect(error).toMatchObject({ fatal: true })
    expect((error as Error).message).not.toContain(KEY)
  })

  it('shows why a request was rejected', async () => {
    const { fetch } = fakeFetch(
      { type: 'error', error: { type: 'invalid_request_error', message: 'credit balance is too low' } },
      400
    )
    await expect(explain(fetch)).rejects.toThrow('credit balance is too low')
  })

  it('tests the connection without project data', async () => {
    const { fetch, requests } = fakeFetch(message())
    await createProvider(settings(), KEY, { fetch }).test(never)
    expect(requests[0].body.messages).toEqual([{ role: 'user', content: 'Reply with the word OK.' }])
  })

  it('refuses to start without a key', () => {
    expect(() => createProvider(settings(), null)).toThrow(
      expect.objectContaining({ code: 'LLM_NOT_CONFIGURED' })
    )
  })
})
