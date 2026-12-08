import { createStore } from 'zustand/vanilla'
import type { IpcResult, PlayRunApi } from '../../../shared/ipc'
import type { RecentWorkspace, RunOptions, TestListing, Workspace } from '../../../shared/types'

const defaultOptions: RunOptions = {
  projects: [],
  workers: null,
  headed: false,
  grep: null,
  grepInvert: null,
  browser: null
}

export type WorkspaceState = {
  workspace: Workspace | null
  recents: RecentWorkspace[]
  listing: TestListing | null
  options: RunOptions
  error: string | null
  loading: boolean
  loadRecents(): Promise<void>
  pick(): Promise<void>
  openRecent(id: string): Promise<void>
  trust(): Promise<void>
  setOptions(patch: Partial<RunOptions>): void
}

export function createWorkspaceStore(api: PlayRunApi) {
  return createStore<WorkspaceState>()((set, get) => {
    // Bumped on every switch, so late answers for an older folder are dropped.
    let generation = 0

    async function list(workspace: Workspace, at: number) {
      set({ loading: true, error: null })
      const result = await api.workspace.listTests(workspace.id)
      if (at !== generation) return
      if (result.ok) set({ listing: result.data, loading: false })
      else set({ error: result.error.message, loading: false })
    }

    async function show(result: IpcResult<Workspace | null>) {
      if (!result.ok) {
        set({ error: result.error.message })
        return
      }
      const workspace = result.data
      if (!workspace) return
      const at = ++generation
      set({ workspace, listing: null, options: defaultOptions, error: null, loading: false })
      await Promise.all([get().loadRecents(), workspace.trusted ? list(workspace, at) : null])
    }

    return {
      workspace: null,
      recents: [],
      listing: null,
      options: defaultOptions,
      error: null,
      loading: false,

      async loadRecents() {
        const result = await api.workspace.listRecent()
        if (result.ok) set({ recents: result.data })
      },
      pick: async () => show(await api.workspace.pick()),
      openRecent: async (id) => show(await api.workspace.openRecent(id)),
      async trust() {
        const current = get().workspace
        if (!current) return
        const at = generation
        const result = await api.workspace.trust(current.id)
        if (at !== generation) return
        if (!result.ok) {
          set({ error: result.error.message })
          return
        }
        set({ workspace: result.data })
        await list(result.data, at)
      },
      setOptions: (patch) => set({ options: { ...get().options, ...patch } })
    }
  })
}
