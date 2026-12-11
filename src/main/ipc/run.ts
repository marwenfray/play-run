import type { PresetStore, WorkspaceRegistry } from '../../core'
import { CHANNELS } from '../../shared/ipc'
import { noInputSchema, runCancelSchema, runStartSchema } from '../../shared/schemas'
import type { RunManager } from '../services/run-manager'
import type { Register } from './handle'

export function registerRunHandlers(
  register: Register,
  registry: WorkspaceRegistry,
  runs: RunManager,
  presets: PresetStore
): void {
  register(CHANNELS.runStart, runStartSchema, async ({ workspaceId, settings, targets }) => {
    const workspace = await registry.get(workspaceId)
    return runs.start(workspace, settings, (await presets.get(workspace.id)).baseUrlVar, targets)
  })
  register(CHANNELS.runGetActive, noInputSchema, async () => runs.getActive())
  register(CHANNELS.runCancel, runCancelSchema, async ({ runId }) => {
    await runs.cancel(runId)
    return null
  })
}
