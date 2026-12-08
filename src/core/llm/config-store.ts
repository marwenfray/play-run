import { z } from 'zod'
import { PlayRunError } from '../../shared/errors'
import { llmSettingsSchema } from '../../shared/schemas'
import type { LlmConfigView, LlmSettings } from '../../shared/types'
import { createJsonStore } from '../config/json-store'

/** Supplied by the caller, so core never depends on where secrets are protected. */
export type SecretCodec = {
  available(): boolean
  encrypt(plain: string): string
  decrypt(stored: string): string
}

const fileSchema = z.object({
  settings: llmSettingsSchema,
  /** A key is only ever used for the destination it was saved for. */
  key: z.object({ boundTo: z.string(), data: z.string() }).nullable()
})
type ConfigFile = z.infer<typeof fileSchema>

const DEFAULTS: ConfigFile = {
  settings: { enabled: false, provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: null },
  key: null
}

export function destinationOf(settings: LlmSettings): string {
  if (settings.provider === 'anthropic') return 'https://api.anthropic.com'
  return new URL(settings.baseUrl ?? '').origin
}
const binding = (settings: LlmSettings) => `${settings.provider} ${destinationOf(settings)}`

export function createLlmConfigStore(filePath: string, codec: SecretCodec) {
  const store = createJsonStore(filePath, fileSchema, DEFAULTS)

  function keyIn(file: ConfigFile): string | null {
    if (!file.key || file.key.boundTo !== binding(file.settings)) return null
    try {
      return codec.decrypt(file.key.data)
    } catch {
      return null
    }
  }
  const view = (file: ConfigFile): LlmConfigView => ({
    ...file.settings,
    hasKey: keyIn(file) !== null,
    canStoreKey: codec.available()
  })

  return {
    async get(): Promise<LlmConfigView> {
      return view(await store.read())
    },

    /** An `apiKey` of undefined keeps the saved one; null removes it. */
    async set(settings: LlmSettings, apiKey?: string | null): Promise<LlmConfigView> {
      if (apiKey && !codec.available()) {
        throw new PlayRunError(
          'KEY_STORAGE_UNAVAILABLE',
          'This system cannot encrypt the API key, so it was not saved.'
        )
      }
      const previous = (await store.read()).key
      let key = previous?.boundTo === binding(settings) ? previous : null
      if (apiKey === null) key = null
      if (apiKey) key = { boundTo: binding(settings), data: codec.encrypt(apiKey) }
      const next = { settings, key }
      await store.write(next)
      return view(next)
    },

    async getKey(): Promise<string | null> {
      return keyIn(await store.read())
    }
  }
}

export type LlmConfigStore = ReturnType<typeof createLlmConfigStore>
