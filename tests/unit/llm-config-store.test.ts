import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createLlmConfigStore, destinationOf, type SecretCodec } from '../../src/core/llm/config-store'
import { llmSettingsSchema } from '../../src/shared/schemas'
import type { LlmSettings } from '../../src/shared/types'

let dir: string
let file: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'playrun-llm-'))
  file = join(dir, 'llm.json')
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

// Reversible and clearly not the plain text, standing in for safeStorage.
const codec: SecretCodec = {
  available: () => true,
  encrypt: (plain) => `enc:${Buffer.from(plain).toString('base64')}`,
  decrypt: (stored) => Buffer.from(stored.slice(4), 'base64').toString()
}
const anthropic: LlmSettings = { enabled: true, provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: null }
const openai = (baseUrl: string): LlmSettings => ({ enabled: true, provider: 'openai', model: 'llama', baseUrl })
const KEY = 'sk-ant-very-secret'

describe('llm config store', () => {
  it('starts disabled with no key', async () => {
    expect(await createLlmConfigStore(file, codec).get()).toEqual({
      enabled: false, provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: null,
      hasKey: false, canStoreKey: true
    })
  })

  it('stores the key only encrypted', async () => {
    const store = createLlmConfigStore(file, codec)
    const view = await store.set(anthropic, KEY)
    expect(view).toMatchObject({ hasKey: true })
    expect(JSON.stringify(view)).not.toContain(KEY)
    expect(await readFile(file, 'utf8')).not.toContain(KEY)
    expect(await createLlmConfigStore(file, codec).getKey()).toBe(KEY)
  })

  it('keeps the key when only the model changes, and removes it on request', async () => {
    const store = createLlmConfigStore(file, codec)
    await store.set(anthropic, KEY)
    await store.set({ ...anthropic, model: 'claude-haiku-5-5', enabled: false })
    expect(await store.getKey()).toBe(KEY)
    expect(await store.set(anthropic, null)).toMatchObject({ hasKey: false })
    expect(await store.getKey()).toBeNull()
  })

  it('drops the key when the provider or URL origin changes', async () => {
    const store = createLlmConfigStore(file, codec)
    await store.set(openai('https://a.test/v1'), KEY)
    await store.set(openai('https://a.test/other'))
    expect(await store.getKey()).toBe(KEY)

    expect(await store.set(openai('https://b.test/v1'))).toMatchObject({ hasKey: false })
    expect(await store.getKey()).toBeNull()
    // Going back does not bring it back.
    await store.set(openai('https://a.test/v1'))
    expect(await store.getKey()).toBeNull()

    await store.set(anthropic, KEY)
    await store.set(openai('https://api.anthropic.com/v1'))
    expect(await store.getKey()).toBeNull()
  })

  it('will not save a key when encryption is unavailable', async () => {
    const store = createLlmConfigStore(file, { ...codec, available: () => false })
    await expect(store.set(anthropic, KEY)).rejects.toMatchObject({ code: 'KEY_STORAGE_UNAVAILABLE' })
    expect(await store.get()).toMatchObject({ enabled: false, hasKey: false, canStoreKey: false })
    // Settings without a key still save, which is all a local server needs.
    await store.set(openai('http://localhost:11434/v1'))
    expect(await store.get()).toMatchObject({ provider: 'openai', enabled: true })
  })

  it('treats an undecryptable key as no key', async () => {
    await createLlmConfigStore(file, codec).set(anthropic, KEY)
    const broken = createLlmConfigStore(file, {
      ...codec,
      decrypt: () => {
        throw new Error('wrong machine')
      }
    })
    expect(await broken.getKey()).toBeNull()
    expect(await broken.get()).toMatchObject({ hasKey: false })
  })

  it('knows where data goes', () => {
    expect(destinationOf(anthropic)).toBe('https://api.anthropic.com')
    expect(destinationOf(openai('http://localhost:11434/v1'))).toBe('http://localhost:11434')
  })

  it.each(['https://x.test/v1', 'http://localhost:11434/v1', 'http://127.0.0.1:1/v1', 'http://[::1]:8/v1'])(
    'accepts %s',
    (url) => expect(llmSettingsSchema.safeParse(openai(url)).success).toBe(true)
  )

  it.each([
    'http://x.test', 'http://localhost.evil.test', 'ftp://x.test', 'https://u:p@x.test',
    'https://x.test/?k=1', 'https://x.test/#a', 'not a url', ''
  ])('refuses %s', (url) => {
    expect(llmSettingsSchema.safeParse(openai(url)).success).toBe(false)
  })

  it('requires a URL for OpenAI-compatible only, and a model name', () => {
    expect(llmSettingsSchema.safeParse({ ...openai(''), baseUrl: null }).success).toBe(false)
    expect(llmSettingsSchema.safeParse({ ...anthropic, baseUrl: 'https://x.test' }).success).toBe(false)
    expect(llmSettingsSchema.safeParse({ ...anthropic, model: '  ' }).success).toBe(false)
    expect(llmSettingsSchema.safeParse({ ...anthropic, model: 'm'.repeat(101) }).success).toBe(false)
  })
})
