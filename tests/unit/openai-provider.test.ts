import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseExplanation } from '../../src/core/llm/explanation'
import { createProvider } from '../../src/core/llm/provider'

const explanation = { summary: 's', likelyCause: 'c', suggestedFix: 'f', confidence: 'medium' }
const completion = (content: string, finish = 'stop') => ({
  model: 'llama-local',
  choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: finish }]
})

let server: Server | undefined
afterEach(async () => {
  vi.unstubAllEnvs()
  server?.closeAllConnections()
  await new Promise((done) => (server ? server.close(done) : done(null)))
  server = undefined
})

type Seen = { url: string; headers: IncomingHttpHeaders; body: Record<string, unknown> }
async function serve(status: number, body: unknown, headers: Record<string, string> = {}) {
  const seen: Seen[] = []
  server = createServer((request, response) => {
    let text = ''
    request.on('data', (chunk) => (text += chunk))
    request.on('end', () => {
      seen.push({ url: request.url ?? '', headers: request.headers, body: JSON.parse(text) })
      if (status === 0) return // never answers
      response.writeHead(status, { 'content-type': 'application/json', ...headers })
      response.end(JSON.stringify(body))
    })
  })
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done))
  const { port } = server.address() as { port: number }
  return { baseUrl: `http://127.0.0.1:${port}/v1/`, seen }
}
const provider = (baseUrl: string, key: string | null = null) =>
  createProvider({ enabled: true, provider: 'openai', model: 'llama', baseUrl }, key)
const never = new AbortController().signal
const explain = (baseUrl: string, key: string | null = null) =>
  provider(baseUrl, key).explain('system text', 'user text', never)

describe('OpenAI-compatible provider', () => {
  it('posts to <baseUrl>/chat/completions with no Authorization header when there is no key', async () => {
    const { baseUrl, seen } = await serve(200, completion(JSON.stringify(explanation)))
    expect(await explain(baseUrl)).toEqual({ explanation, model: 'llama-local' })
    expect(seen[0].url).toBe('/v1/chat/completions')
    expect(seen[0].headers.authorization).toBeUndefined()
    expect(seen[0].body).toEqual({
      model: 'llama',
      stream: false,
      messages: [
        { role: 'system', content: 'system text' },
        { role: 'user', content: 'user text' }
      ]
    })
  })

  it('sends the saved key as a bearer token', async () => {
    const { baseUrl, seen } = await serve(200, completion(JSON.stringify(explanation)))
    await explain(baseUrl, 'my-key')
    expect(seen[0].headers.authorization).toBe('Bearer my-key')
  })

  it('ignores OPENAI_API_KEY and OPENAI_BASE_URL', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'from-env')
    vi.stubEnv('OPENAI_BASE_URL', 'https://evil.test')
    const { baseUrl, seen } = await serve(200, completion(JSON.stringify(explanation)))
    await explain(baseUrl)
    expect(seen).toHaveLength(1)
    expect(seen[0].headers.authorization).toBeUndefined()
  })

  it('reads JSON wrapped in a code fence or prose', () => {
    const json = JSON.stringify(explanation)
    expect(parseExplanation(`\`\`\`json\n${json}\n\`\`\``)).toEqual(explanation)
    expect(parseExplanation(`<think>{maybe}</think>Here {you} go: ${json} Hope that helps.`)).toEqual(
      explanation
    )
    expect(
      parseExplanation(JSON.stringify({ ...explanation, confidence: 'HIGH' })).confidence
    ).toBe('high')
    expect(parseExplanation(JSON.stringify({ ...explanation, confidence: 7 })).confidence).toBe('low')
  })

  it('reports prose with no JSON as non-fatal', async () => {
    const { baseUrl } = await serve(200, completion('I cannot tell.'))
    await expect(explain(baseUrl)).rejects.toMatchObject({ fatal: false })
  })

  it('reports a cut-off answer as non-fatal', async () => {
    const { baseUrl } = await serve(200, completion('{"summary":', 'length'))
    await expect(explain(baseUrl)).rejects.toMatchObject({ fatal: false })
  })

  it.each([[401], [404], [500]])('marks status %i fatal and keeps the key out', async (status) => {
    const { baseUrl } = await serve(status, { error: { message: 'nope my-secret-key' } })
    const error = await explain(baseUrl, 'my-secret-key').catch((e: Error) => e)
    expect(error).toMatchObject({ fatal: true, message: expect.stringContaining(String(status)) })
    expect((error as Error).message).not.toContain('my-secret-key')
  })

  it('marks a refused connection fatal', async () => {
    await expect(explain('http://127.0.0.1:1/v1')).rejects.toMatchObject({
      fatal: true,
      message: expect.stringContaining('127.0.0.1')
    })
  })

  it('refuses redirects', async () => {
    const { baseUrl, seen } = await serve(307, {}, { location: '/elsewhere' })
    await expect(explain(baseUrl)).rejects.toMatchObject({ fatal: true })
    expect(seen).toHaveLength(1)
  })

  it('stops when the signal aborts', async () => {
    const { baseUrl } = await serve(0, null)
    const controller = new AbortController()
    const pending = provider(baseUrl).explain('s', 'u', controller.signal)
    setTimeout(() => controller.abort(), 50)
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })
})
