import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createModelsStore, destinationOf, type SecretCodec } from '../../src/core/llm/models-store'
import type { ModelInput } from '../../src/shared/types'

let dir: string
let file: string
let legacy: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'playrun-models-'))
  file = join(dir, 'models.json')
  legacy = join(dir, 'llm.json')
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

// Reversible and clearly not the plain text, standing in for safeStorage.
const codec: SecretCodec = {
  available: () => true,
  encrypt: (plain) => `enc:${Buffer.from(plain).toString('base64')}`,
  decrypt: (stored) => {
    if (!stored.startsWith('enc:')) throw new Error('cannot decrypt')
    return Buffer.from(stored.slice(4), 'base64').toString()
  }
}
const KEY = 'sk-very-secret-key'

const deepseek = (overrides: Partial<ModelInput> = {}): ModelInput => ({
  id: null,
  name: 'DeepSeek',
  preset: 'deepseek',
  provider: 'openai',
  model: 'deepseek-flash',
  baseUrl: 'https://api.deepseek.com/v1',
  ...overrides
})
const ollama = (overrides: Partial<ModelInput> = {}): ModelInput => ({
  id: null,
  name: 'Ollama llama',
  preset: 'ollama',
  provider: 'openai',
  model: 'llama3.2',
  baseUrl: 'http://localhost:11434/v1',
  ...overrides
})

describe('models store', () => {
  it('starts empty', async () => {
    expect(await createModelsStore(file, codec).list()).toEqual({
      models: [],
      activeId: null,
      canStoreKey: true
    })
  })

  it('creates a model, makes the first one active, and never returns the key', async () => {
    const store = createModelsStore(file, codec)
    const view = await store.save(deepseek(), KEY)
    expect(view.models).toHaveLength(1)
    const [model] = view.models
    expect(model).toMatchObject({ name: 'DeepSeek', hasKey: true, preset: 'deepseek' })
    expect(model.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(view.activeId).toBe(model.id)
    expect(JSON.stringify(view)).not.toContain(KEY)
    expect(await readFile(file, 'utf8')).not.toContain(KEY)
    expect(await store.getKey(model.id)).toBe(KEY)

    const second = await store.save(ollama())
    expect(second.activeId).toBe(model.id)
    expect(second.models[1]).toMatchObject({ hasKey: false })
  })

  it('keeps the key when apiKey is undefined and removes it when null', async () => {
    const store = createModelsStore(file, codec)
    const { models } = await store.save(deepseek(), KEY)
    const id = models[0].id
    await store.save(deepseek({ id, name: 'Renamed', model: 'deepseek-v4-pro' }))
    expect(await store.getKey(id)).toBe(KEY)
    const removed = await store.save(deepseek({ id, name: 'Renamed' }), null)
    expect(removed.models[0].hasKey).toBe(false)
    expect(await store.getKey(id)).toBeNull()
  })

  it('drops the key when the destination changes', async () => {
    const store = createModelsStore(file, codec)
    const { models } = await store.save(deepseek(), KEY)
    const id = models[0].id
    const moved = await store.save(deepseek({ id, baseUrl: 'https://evil.example/v1' }))
    expect(moved.models[0].hasKey).toBe(false)
    expect(await store.getKey(id)).toBeNull()
    // Moving back does not bring it back: it was removed, not hidden.
    await store.save(deepseek({ id }))
    expect(await store.getKey(id)).toBeNull()
  })

  it('keeps keys apart between models', async () => {
    const store = createModelsStore(file, codec)
    const first = (await store.save(deepseek(), KEY)).models[0].id
    const second = (await store.save(deepseek({ name: 'Other' }), 'other-key')).models[1].id
    expect(await store.getKey(first)).toBe(KEY)
    expect(await store.getKey(second)).toBe('other-key')
  })

  it('rejects a duplicate name ignoring case', async () => {
    const store = createModelsStore(file, codec)
    await store.save(deepseek())
    await expect(store.save(ollama({ name: 'deepseek' }))).rejects.toMatchObject({
      code: 'MODEL_NAME_TAKEN'
    })
  })

  it('lets a model keep its own name when edited', async () => {
    const store = createModelsStore(file, codec)
    const id = (await store.save(deepseek())).models[0].id
    await expect(store.save(deepseek({ id, name: 'DEEPSEEK' }))).resolves.toBeTruthy()
  })

  it('rejects the 51st model', async () => {
    const store = createModelsStore(file, codec)
    for (let i = 0; i < 50; i++) await store.save(ollama({ name: `m${i}` }))
    await expect(store.save(ollama({ name: 'one more' }))).rejects.toMatchObject({
      code: 'MODEL_LIMIT'
    })
  })

  it('rejects saving an unknown id', async () => {
    const store = createModelsStore(file, codec)
    await expect(
      store.save(deepseek({ id: '00000000-0000-4000-8000-000000000000' }))
    ).rejects.toMatchObject({ code: 'MODEL_NOT_FOUND' })
  })

  it('deleting the active model activates the first remaining one, or none', async () => {
    const store = createModelsStore(file, codec)
    const a = (await store.save(deepseek(), KEY)).models[0].id
    const b = (await store.save(ollama())).models[1].id
    const after = await store.delete(a)
    expect(after.models.map((m) => m.id)).toEqual([b])
    expect(after.activeId).toBe(b)
    expect(await store.getKey(a)).toBeNull()
    expect(await readFile(file, 'utf8')).not.toContain('enc:')
    expect((await store.delete(b)).activeId).toBeNull()
  })

  it('sets the active model, and refuses an unknown one', async () => {
    const store = createModelsStore(file, codec)
    await store.save(deepseek())
    const b = (await store.save(ollama())).models[1].id
    expect((await store.setActive(b)).activeId).toBe(b)
    expect((await store.setActive(null)).activeId).toBeNull()
    await expect(store.setActive('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({
      code: 'MODEL_NOT_FOUND'
    })
  })

  it('gets a profile by id', async () => {
    const store = createModelsStore(file, codec)
    const id = (await store.save(deepseek(), KEY)).models[0].id
    expect(await store.get(id)).toEqual({
      id,
      name: 'DeepSeek',
      preset: 'deepseek',
      provider: 'openai',
      model: 'deepseek-flash',
      baseUrl: 'https://api.deepseek.com/v1'
    })
    expect(await store.get('missing')).toBeNull()
  })

  it('refuses a key when the codec is unavailable', async () => {
    const store = createModelsStore(file, { ...codec, available: () => false })
    expect((await store.list()).canStoreKey).toBe(false)
    await expect(store.save(deepseek(), KEY)).rejects.toMatchObject({
      code: 'KEY_STORAGE_UNAVAILABLE'
    })
  })

  describe('migration from llm.json', () => {
    const legacyFile = (settings: object, key: object | null) =>
      writeFile(legacy, JSON.stringify({ settings, key }))

    it('migrates llm.json into the first active model, with its bound key', async () => {
      await legacyFile(
        { enabled: false, provider: 'openai', model: 'llama3', baseUrl: 'http://localhost:11434/v1' },
        { boundTo: 'openai http://localhost:11434', data: codec.encrypt('k') }
      )
      const before = await readFile(legacy, 'utf8')
      const store = createModelsStore(file, codec, legacy)
      const view = await store.list()
      expect(view.models).toHaveLength(1)
      expect(view.models[0]).toMatchObject({ name: 'llama3', preset: 'ollama', hasKey: true })
      expect(view.activeId).toBe(view.models[0].id)
      expect(await store.getKey(view.models[0].id)).toBe('k')
      expect(await readFile(legacy, 'utf8')).toBe(before)
    })

    it('migrates an anthropic setting to the anthropic preset', async () => {
      await legacyFile(
        { enabled: true, provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: null },
        { boundTo: 'anthropic https://api.anthropic.com', data: codec.encrypt(KEY) }
      )
      const store = createModelsStore(file, codec, legacy)
      const [model] = (await store.list()).models
      expect(model).toMatchObject({ preset: 'anthropic', provider: 'anthropic', hasKey: true })
      expect(await store.getKey(model.id)).toBe(KEY)
    })

    it('uses the custom preset for a server no preset knows', async () => {
      await legacyFile(
        { enabled: true, provider: 'openai', model: 'x', baseUrl: 'https://llm.example.com/v1' },
        null
      )
      const [model] = (await createModelsStore(file, codec, legacy).list()).models
      expect(model.preset).toBe('custom')
    })

    it('migrates without a key when the legacy key is unbound or unreadable', async () => {
      await legacyFile(
        { enabled: true, provider: 'openai', model: 'a', baseUrl: 'https://api.deepseek.com/v1' },
        { boundTo: 'openai https://other.example', data: codec.encrypt('k') }
      )
      expect((await createModelsStore(file, codec, legacy).list()).models[0].hasKey).toBe(false)

      await rm(file)
      await legacyFile(
        { enabled: true, provider: 'openai', model: 'a', baseUrl: 'https://api.deepseek.com/v1' },
        { boundTo: 'openai https://api.deepseek.com', data: 'garbage' }
      )
      expect((await createModelsStore(file, codec, legacy).list()).models[0].hasKey).toBe(false)
    })

    it('ignores an unreadable llm.json and leaves it in place', async () => {
      await writeFile(legacy, '{ not json')
      expect((await createModelsStore(file, codec, legacy).list()).models).toEqual([])
      expect(await readFile(legacy, 'utf8')).toBe('{ not json')
    })

    it('does not migrate again after a damaged models.json was set aside', async () => {
      const store = createModelsStore(file, codec, legacy)
      await store.save(deepseek())
      await legacyFile(
        { enabled: true, provider: 'openai', model: 'deleted-long-ago', baseUrl: 'http://localhost:11434/v1' },
        null
      )
      await writeFile(file, '{ damaged')
      const view = await createModelsStore(file, codec, legacy).list()
      expect(view.models).toEqual([])
      expect((await createModelsStore(file, codec, legacy).list()).models).toEqual([])
    })

    it('ignores llm.json once models.json exists', async () => {
      const store = createModelsStore(file, codec, legacy)
      await store.save(deepseek())
      await legacyFile(
        { enabled: true, provider: 'openai', model: 'late', baseUrl: 'http://localhost:11434/v1' },
        null
      )
      const view = await createModelsStore(file, codec, legacy).list()
      expect(view.models.map((m) => m.name)).toEqual(['DeepSeek'])
    })
  })

  it('names destinations by origin', () => {
    expect(destinationOf({ provider: 'anthropic', baseUrl: null })).toBe('https://api.anthropic.com')
    expect(destinationOf({ provider: 'openai', baseUrl: 'http://localhost:11434/v1' })).toBe(
      'http://localhost:11434'
    )
  })
})
