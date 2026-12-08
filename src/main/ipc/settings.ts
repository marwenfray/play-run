import { listEnvProfiles, type PresetStore, type WorkspaceRegistry } from '../../core'
import { CHANNELS } from '../../shared/ipc'
import {
  presetDeleteSchema,
  presetSaveSchema,
  settingsUpdateSchema,
  workspaceIdSchema
} from '../../shared/schemas'
import type { Register } from './handle'

export function registerSettingsHandlers(
  register: Register,
  registry: WorkspaceRegistry,
  presets: PresetStore
): void {
  // Resolving first means settings are only kept for folders the user opened.
  const known = async (workspaceId: string) => (await registry.get(workspaceId)).id

  register(CHANNELS.presetList, workspaceIdSchema, async ({ workspaceId }) =>
    presets.get(await known(workspaceId))
  )
  register(CHANNELS.presetSave, presetSaveSchema, async ({ workspaceId, name, settings }) =>
    presets.save(await known(workspaceId), name, settings)
  )
  register(CHANNELS.presetDelete, presetDeleteSchema, async ({ workspaceId, presetId }) =>
    presets.delete(await known(workspaceId), presetId)
  )
  register(CHANNELS.settingsUpdate, settingsUpdateSchema, async ({ workspaceId, patch }) =>
    presets.update(await known(workspaceId), patch)
  )
  register(CHANNELS.envListProfiles, workspaceIdSchema, async ({ workspaceId }) =>
    listEnvProfiles((await registry.get(workspaceId)).rootPath)
  )
}
