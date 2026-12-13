import { randomUUID } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { z } from 'zod'
import { PlayRunError } from '../../shared/errors'
import { MODEL_PRESETS } from '../../shared/model-presets'
import { llmSettingsSchema } from '../../shared/schemas'
import type { LlmSettings, ModelInput, ModelProfile, ModelsView } from '../../shared/types'
import { createJsonStore } from '../config/json-store'

/** Supplied by the caller, so core never depends on where secrets are protected. */
export type SecretCodec = {
  available(): boolean
  encrypt(plain: string): string
  decrypt(stored: string): string
}

const MAX_MODELS = 50

const keySchema = z.object({ boundTo: z.string(), data: z.string() })
const profileSchema = z.object({
  id: z.string(),
  name: z.string(),
  preset: z.string(),
  provider: z.enum(['anthropic', 'openai']),
  model: z.string(),
  baseUrl: z.string().nullable()
})
const fileSchema = z.object({
  activeId: z.string().nullable(),
  models: z.array(profileSchema),
  /** A key is only ever used for the destination it was saved for. */
  keys: z.record(z.string(), keySchema)
})
type ModelsFile = z.infer<typeof fileSchema>

// The single setting saved by earlier versions.
const legacySchema = z.object({
  settings: z.object({
    provider: z.enum(['anthropic', 'openai']),
    model: z.string(),
    baseUrl: z.string().nullable()
  }),
  key: keySchema.nullable()
})

export function destinationOf(settings: Pick<LlmSettings, 'provider' | 'baseUrl'>): string {
  if (settings.provider === 'anthropic') return 'https://api.anthropic.com'
  return new URL(settings.baseUrl ?? '').origin
}
const binding = (settings: Pick<LlmSettings, 'provider' | 'baseUrl'>) =>
  `${settings.provider} ${destinationOf(settings)}`

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

function presetFor(settings: LlmSettings): string {
  if (settings.provider === 'anthropic') return 'anthropic'
  const match = MODEL_PRESETS.find((p) => p.provider === 'openai' && p.baseUrl === settings.baseUrl)
  return match?.id ?? 'custom'
}

/** The old llm.json as one model, or null when there is nothing usable in it. */
async function readLegacy(legacyFile: string): Promise<ModelsFile | null> {
  const text = await readFile(legacyFile, 'utf8').catch(() => null)
  if (text === null) return null
  let parsed: z.infer<typeof legacySchema>
  try {
    parsed = legacySchema.parse(JSON.parse(text))
  } catch {
    return null
  }
  const settings = parsed.settings
  if (!llmSettingsSchema.safeParse(settings).success) return null
  const id = randomUUID()
  const profile: ModelProfile = {
    id,
    name: settings.model.slice(0, 60),
    preset: presetFor(settings),
    ...settings
  }
  const keys: ModelsFile['keys'] = {}
  if (parsed.key && parsed.key.boundTo === binding(settings)) keys[id] = parsed.key
  return { activeId: id, models: [profile], keys }
}

export function createModelsStore(filePath: string, codec: SecretCodec, legacyFile?: string) {
  const store = createJsonStore<ModelsFile>(filePath, fileSchema, {
    activeId: null,
    models: [],
    keys: {}
  })
  let queue: Promise<unknown> = Promise.resolve()

  const exists = (path: string) =>
    stat(path).then(
      () => true,
      () => false
    )

  async function read(): Promise<ModelsFile> {
    // A damaged models.json is set aside as .bak; migrating then would bring back a
    // model and key the user may have deleted since.
    const migrate =
      legacyFile && !(await exists(filePath)) && !(await exists(`${filePath}.bak`))
    if (migrate) {
      const migrated = await readLegacy(legacyFile)
      if (migrated) {
        await store.write(migrated)
        return migrated
      }
    }
    return store.read()
  }

  function keyOf(file: ModelsFile, profile: ModelProfile): string | null {
    const key = file.keys[profile.id]
    if (!key || key.boundTo !== binding(profile)) return null
    try {
      return codec.decrypt(key.data)
    } catch {
      return null
    }
  }

  const view = (file: ModelsFile): ModelsView => ({
    models: file.models.map((m) => ({ ...m, hasKey: keyOf(file, m) !== null })),
    activeId: file.activeId,
    canStoreKey: codec.available()
  })

  // One task at a time, so concurrent changes cannot overwrite each other.
  function change<T>(task: (file: ModelsFile) => Promise<T> | T, write: boolean): Promise<T> {
    const next = queue.then(async () => {
      const file = await read()
      const result = await task(file)
      if (write) await store.write(file)
      return result
    })
    queue = next.catch(() => {})
    return next
  }

  const notFound = () => new PlayRunError('MODEL_NOT_FOUND', 'That model no longer exists.')

  return {
    list: () => change((file) => view(file), false),

    /** An `apiKey` of undefined keeps the saved one; null removes it. */
    save: (input: ModelInput, apiKey?: string | null) =>
      change((file) => {
        if (apiKey && !codec.available()) {
          throw new PlayRunError(
            'KEY_STORAGE_UNAVAILABLE',
            'This system cannot encrypt the API key, so it was not saved.'
          )
        }
        const index = input.id === null ? -1 : file.models.findIndex((m) => m.id === input.id)
        if (input.id !== null && index === -1) throw notFound()
        const id = input.id ?? randomUUID()
        if (file.models.some((m) => m.id !== id && sameName(m.name, input.name))) {
          throw new PlayRunError('MODEL_NAME_TAKEN', `A model named "${input.name}" already exists.`)
        }
        if (index === -1 && file.models.length >= MAX_MODELS) {
          throw new PlayRunError('MODEL_LIMIT', `You can save ${MAX_MODELS} models. Delete one first.`)
        }

        const profile: ModelProfile = { ...input, id }
        if (index === -1) file.models.push(profile)
        else file.models[index] = profile
        if (file.activeId === null) file.activeId = id

        // A key saved for another destination is removed, never kept aside.
        const previous = file.keys[id]
        if (apiKey === null || (previous && previous.boundTo !== binding(profile))) {
          delete file.keys[id]
        }
        if (apiKey) file.keys[id] = { boundTo: binding(profile), data: codec.encrypt(apiKey) }
        return view(file)
      }, true),

    delete: (id: string) =>
      change((file) => {
        file.models = file.models.filter((m) => m.id !== id)
        delete file.keys[id]
        if (file.activeId === id) file.activeId = file.models[0]?.id ?? null
        return view(file)
      }, true),

    setActive: (id: string | null) =>
      change((file) => {
        if (id !== null && !file.models.some((m) => m.id === id)) throw notFound()
        file.activeId = id
        return view(file)
      }, true),

    get: (id: string) =>
      change((file) => file.models.find((m) => m.id === id) ?? null, false),

    getKey: (id: string) =>
      change((file) => {
        const profile = file.models.find((m) => m.id === id)
        return profile ? keyOf(file, profile) : null
      }, false)
  }
}

export type ModelsStore = ReturnType<typeof createModelsStore>
