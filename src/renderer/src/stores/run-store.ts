import { createStore } from 'zustand/vanilla'
import type { PlayRunApi, RunStatusEvent } from '../../../shared/ipc'
import type { RunSettings, RunStatus, RunTarget } from '../../../shared/types'

export type RunState = {
  status: RunStatus | 'idle'
  runId: string | null
  error: string | null
  /** Counts starts, so the terminal knows when to clear. */
  generation: number
  start(workspaceId: string, settings: RunSettings, targets?: RunTarget[]): Promise<void>
  cancel(): Promise<void>
  /** Re-attaches to a run that outlived a window reload. */
  restore(): Promise<void>
}

export const isActive = (state: Pick<RunState, 'status'>) =>
  state.status === 'queued' || state.status === 'running'

export const canCancel = (state: Pick<RunState, 'status' | 'runId'>) =>
  isActive(state) && state.runId !== null

export function createRunStore(api: PlayRunApi) {
  const finished = new Set<string>()

  const store = createStore<RunState>()((set, get) => ({
    status: 'idle',
    runId: null,
    error: null,
    generation: 0,

    async start(workspaceId, settings, targets = []) {
      if (isActive(get())) return
      const previous = get().runId
      if (previous) finished.add(previous)
      set({ status: 'queued', runId: null, error: null, generation: get().generation + 1 })
      const result = await api.run.start(workspaceId, settings, targets)
      if (result.ok) set({ runId: result.data.runId })
      else set({ status: 'error', error: result.error.message })
    },

    async restore() {
      const result = await api.run.getActive()
      // Anything learned from events meanwhile is newer than this reply.
      if (result.ok && result.data && get().runId === null && !isActive(get())) set(result.data)
    },

    async cancel() {
      const { runId } = get()
      if (!runId) return
      const result = await api.run.cancel(runId)
      if (!result.ok) set({ error: result.error.message })
    }
  }))

  api.run.onStatus(({ runId, status }: RunStatusEvent) => {
    const current = store.getState().runId
    // Events can beat the reply to start(), so an unknown id is adopted until one is set.
    if (finished.has(runId) || (current !== null && current !== runId)) return
    store.setState({ status, runId })
  })

  return store
}
