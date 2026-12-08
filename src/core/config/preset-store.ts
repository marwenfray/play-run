import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { PlayRunError } from '../../shared/errors'
import { baseUrlVarSchema, runSettingsSchema } from '../../shared/schemas'
import { DEFAULT_SETTINGS, type RunSettings, type WorkspaceSettings } from '../../shared/types'
import { createJsonStore } from './json-store'

const MAX_PRESETS = 50

const stateSchema = z.object({
  workspaces: z.record(
    z.string(),
    z.object({
      baseUrlVar: baseUrlVarSchema,
      current: runSettingsSchema,
      presets: z.array(z.object({ id: z.string(), name: z.string(), settings: runSettingsSchema }))
    })
  )
})
type State = z.infer<typeof stateSchema>

const defaults = (): WorkspaceSettings => ({
  baseUrlVar: 'BASE_URL',
  current: { ...DEFAULT_SETTINGS },
  presets: []
})

export function createPresetStore(storeFile: string) {
  const store = createJsonStore<State>(storeFile, stateSchema, { workspaces: {} })
  let queue: Promise<unknown> = Promise.resolve()

  // One task at a time, so concurrent changes cannot overwrite each other.
  function change(
    workspaceId: string,
    apply?: (settings: WorkspaceSettings) => void
  ): Promise<WorkspaceSettings> {
    const next = queue.then(async () => {
      const state = await store.read()
      const settings = state.workspaces[workspaceId] ?? defaults()
      if (apply) {
        apply(settings)
        state.workspaces[workspaceId] = settings
        await store.write(state)
      }
      return settings
    })
    queue = next.catch(() => {})
    return next
  }

  return {
    get: (workspaceId: string) => change(workspaceId),

    update: (workspaceId: string, patch: { baseUrlVar?: string; current?: RunSettings }) =>
      change(workspaceId, (settings) => {
        if (patch.baseUrlVar !== undefined) settings.baseUrlVar = patch.baseUrlVar
        if (patch.current !== undefined) settings.current = patch.current
      }),

    /** Saving under an existing name replaces that preset. */
    save: (workspaceId: string, name: string, preset: RunSettings) =>
      change(workspaceId, (settings) => {
        const same = (other: string) => other.toLowerCase() === name.toLowerCase()
        const index = settings.presets.findIndex((p) => same(p.name))
        const existing = settings.presets[index]
        if (existing) {
          settings.presets[index] = { id: existing.id, name, settings: preset }
        } else if (settings.presets.length >= MAX_PRESETS) {
          throw new PlayRunError(
            'PRESET_LIMIT',
            `A project can have ${MAX_PRESETS} presets. Delete one first.`
          )
        } else {
          settings.presets.push({ id: randomUUID(), name, settings: preset })
        }
      }),

    delete: (workspaceId: string, presetId: string) =>
      change(workspaceId, (settings) => {
        settings.presets = settings.presets.filter((p) => p.id !== presetId)
      })
  }
}

export type PresetStore = ReturnType<typeof createPresetStore>
