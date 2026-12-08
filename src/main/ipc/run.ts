import type { WorkspaceRegistry } from '../../core'
import { CHANNELS } from '../../shared/ipc'
import { runCancelSchema, runStartSchema } from '../../shared/schemas'
import type { RunManager } from '../services/run-manager'
import type { Register } from './handle'

export function registerRunHandlers(
  register: Register,
  registry: WorkspaceRegistry,
  runs: RunManager
): void {
  register(CHANNELS.runStart, runStartSchema, async ({ workspaceId, options }) =>
    runs.start(await registry.get(workspaceId), options)
  )
  register(CHANNELS.runCancel, runCancelSchema, async ({ runId }) => {
    await runs.cancel(runId)
    return null
  })
}
