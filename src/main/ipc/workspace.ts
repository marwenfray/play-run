import { dialog, type BrowserWindow } from 'electron'
import type { PresetStore, WorkspaceRegistry } from '../../core'
import { PlayRunError } from '../../shared/errors'
import { CHANNELS } from '../../shared/ipc'
import { idSchema, listTestsSchema, noInputSchema } from '../../shared/schemas'
import type { ListingManager } from '../services/listing-manager'
import type { Register } from './handle'

export function registerWorkspaceHandlers(
  register: Register,
  registry: WorkspaceRegistry,
  listings: ListingManager,
  presets: PresetStore,
  getWindow: () => BrowserWindow | null
): void {
  register(CHANNELS.workspacePick, noInputSchema, async () => {
    const window = getWindow()
    if (!window) return null
    const picked = await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
    const [folder] = picked.filePaths
    return picked.canceled || !folder ? null : registry.open(folder)
  })
  register(CHANNELS.workspaceOpenRecent, idSchema, ({ id }) => registry.openById(id))
  register(CHANNELS.workspaceListRecent, noInputSchema, () => registry.listRecent())
  register(CHANNELS.workspaceTrust, idSchema, ({ id }) => registry.trust(id))
  register(CHANNELS.workspaceListTests, listTestsSchema, async ({ id, target }) => {
    const workspace = await registry.get(id)
    // Listing loads the config and spec files, which is running project code.
    if (!workspace.trusted) {
      throw new PlayRunError('UNTRUSTED_WORKSPACE', 'Trust this folder before listing its tests.')
    }
    const { browser, ...environment } = target
    return listings.list({
      workspaceRoot: workspace.rootPath,
      configPath: workspace.configPath,
      environment,
      baseUrlVar: (await presets.get(workspace.id)).baseUrlVar,
      browser
    })
  })
}
