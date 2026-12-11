import { createStore } from 'zustand/vanilla'
import type { IpcResult, PlayRunApi } from '../../../shared/ipc'
import { baseUrlSchema, baseUrlVarSchema } from '../../../shared/schemas'
import {
  DEFAULT_SETTINGS,
  type Preset,
  type RecentWorkspace,
  type RunSettings,
  type RunTarget,
  type SuiteNode,
  type TestListing,
  type Workspace,
  type WorkspaceSettings
} from '../../../shared/types'

export type WorkspaceState = {
  workspace: Workspace | null
  recents: RecentWorkspace[]
  listing: TestListing | null
  settings: RunSettings
  /** Tests picked in the tree. Empty means every test runs. Never saved. */
  selection: RunTarget[]
  presets: Preset[]
  selectedPresetId: string | null
  envFiles: string[]
  baseUrlVar: string
  error: string | null
  loading: boolean
  loadRecents(): Promise<void>
  pick(): Promise<void>
  openRecent(id: string): Promise<void>
  trust(): Promise<void>
  /** Without `additive` the pick replaces the selection; with it, the pick is toggled. */
  select(target: RunTarget, additive: boolean): void
  clearSelection(): void
  setSettings(patch: Partial<RunSettings>): Promise<void>
  selectPreset(id: string | null): Promise<void>
  savePreset(name: string): Promise<void>
  deletePreset(id: string): Promise<void>
  setBaseUrlVar(name: string): Promise<void>
  /** Re-reads env files and lists the tests again. */
  refresh(): Promise<void>
}

// Only these change what Playwright loads, so only these require a new listing.
const changesListing = (a: RunSettings, b: RunSettings) =>
  a.envFile !== b.envFile || a.baseUrl !== b.baseUrl || a.browser !== b.browser

const sameSettings = (a: RunSettings, b: RunSettings) =>
  (Object.keys(DEFAULT_SETTINGS) as (keyof RunSettings)[]).every(
    (key) => JSON.stringify(a[key]) === JSON.stringify(b[key])
  )

const sameTarget = (a: RunTarget, b: RunTarget) => a.file === b.file && a.line === b.line

/** Is this pick still something the listing offers? */
function exists(suites: SuiteNode[], target: RunTarget): boolean {
  return suites.some(
    (suite) =>
      (suite.file === target.file &&
        (target.line === null || suite.tests.some((test) => test.line === target.line))) ||
      exists(suite.suites, target)
  )
}

const fresh = {
  listing: null,
  settings: DEFAULT_SETTINGS,
  selection: [],
  presets: [],
  selectedPresetId: null,
  envFiles: [],
  baseUrlVar: 'BASE_URL',
  error: null,
  loading: false
}

export function createWorkspaceStore(api: PlayRunApi) {
  return createStore<WorkspaceState>()((set, get) => {
    // Late answers for an older folder, or an older listing, are dropped.
    let generation = 0
    let listingRequest = 0

    async function list() {
      const { workspace, settings } = get()
      if (!workspace?.trusted) return
      const request = ++listingRequest
      set({ loading: true, error: null })
      const { envFile, baseUrl, browser } = settings
      const result = await api.workspace.listTests(workspace.id, { envFile, baseUrl, browser })
      if (request !== listingRequest) return
      if (!result.ok) {
        set({ listing: null, error: result.error.message, loading: false })
        return
      }
      set({
        listing: result.data,
        loading: false,
        settings: fit(get().settings, result.data),
        // A failed listing says nothing about the tests, so the picks stay.
        selection:
          result.data.errors.length > 0
            ? get().selection
            : get().selection.filter((target) => exists(result.data.suites, target))
      })
    }

    // Saved choices the config no longer offers would otherwise be stuck, unseen.
    function fit(settings: RunSettings, listing: TestListing): RunSettings {
      if (listing.errors.length > 0) return settings
      const projects = settings.projects.filter((p) => listing.projects.includes(p))
      const browser = listing.projects.length > 0 ? null : settings.browser
      if (projects.length === settings.projects.length && browser === settings.browser) {
        return settings
      }
      return { ...settings, projects, browser }
    }

    // Unwraps a reply for the folder that is still open, or records why it failed.
    function take<T>(result: IpcResult<T>, at: number): T | undefined {
      if (at !== generation) return undefined
      if (result.ok) return result.data
      set({ error: result.error.message })
      return undefined
    }

    async function show(result: IpcResult<Workspace | null>) {
      if (!result.ok) {
        set({ error: result.error.message })
        return
      }
      const workspace = result.data
      if (!workspace) return
      const at = ++generation

      // Load first and switch in one step: a form showing defaults would let edits be
      // overwritten, or a run start without the saved environment.
      const [saved, envFiles] = await Promise.all([
        api.preset.list(workspace.id),
        api.env.listProfiles(workspace.id),
        get().loadRecents()
      ])
      if (at !== generation) return
      listingRequest++
      set({ ...fresh, workspace })

      const settings = take<WorkspaceSettings>(saved, at)
      const files = take(envFiles, at)
      if (settings) {
        const match = settings.presets.find((p) => sameSettings(p.settings, settings.current))
        set({
          settings: settings.current,
          presets: settings.presets,
          baseUrlVar: settings.baseUrlVar,
          selectedPresetId: match?.id ?? null
        })
      }
      if (files) set({ envFiles: files })
      await list()
    }

    async function apply(next: RunSettings, selectedPresetId: string | null) {
      const { workspace, settings: previous } = get()
      if (!workspace) return
      const at = generation
      set({ settings: next, selectedPresetId, error: null })
      const saving = api.settings.update(workspace.id, { current: next })
      const relist = changesListing(previous, next) ? list() : undefined
      take(await saving, at)
      await relist
    }

    return {
      ...fresh,
      workspace: null,
      recents: [],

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
        const workspace = take(await api.workspace.trust(current.id), at)
        if (!workspace) return
        set({ workspace })
        await list()
      },

      select(target, additive) {
        const current = get().selection
        if (!additive) {
          set({ selection: [target] })
        } else if (current.some((t) => sameTarget(t, target))) {
          set({ selection: current.filter((t) => !sameTarget(t, target)) })
        } else {
          set({ selection: [...current, target] })
        }
      },

      clearSelection: () => set({ selection: [] }),

      async setSettings(patch) {
        if (patch.baseUrl && !baseUrlSchema.safeParse(patch.baseUrl).success) {
          set({ error: 'Enter the base URL as a full http:// or https:// address.' })
          return
        }
        await apply({ ...get().settings, ...patch }, null)
      },

      async selectPreset(id) {
        const preset = get().presets.find((p) => p.id === id)
        if (!preset) {
          set({ selectedPresetId: null })
          return
        }
        await apply({ ...preset.settings }, preset.id)
      },

      async savePreset(name) {
        const { workspace, settings } = get()
        const trimmed = name.trim()
        if (!workspace || !trimmed) return
        const at = generation
        const saved = take(await api.preset.save(workspace.id, trimmed, settings), at)
        if (!saved) return
        const preset = saved.presets.find((p) => p.name.toLowerCase() === trimmed.toLowerCase())
        set({ presets: saved.presets, selectedPresetId: preset?.id ?? null, error: null })
      },

      async deletePreset(id) {
        const { workspace } = get()
        if (!workspace) return
        const at = generation
        const saved = take(await api.preset.delete(workspace.id, id), at)
        if (!saved) return
        const selected = get().selectedPresetId
        set({ presets: saved.presets, selectedPresetId: selected === id ? null : selected })
      },

      async setBaseUrlVar(name) {
        const { workspace, baseUrlVar } = get()
        if (!workspace || name === baseUrlVar) return
        if (!baseUrlVarSchema.safeParse(name).success) {
          set({ error: `"${name}" cannot be used as the base URL variable.` })
          return
        }
        const at = generation
        if (!take(await api.settings.update(workspace.id, { baseUrlVar: name }), at)) return
        set({ baseUrlVar: name, error: null })
        if (get().settings.baseUrl) await list()
      },

      async refresh() {
        const { workspace } = get()
        if (!workspace) return
        const at = generation
        const files = take(await api.env.listProfiles(workspace.id), at)
        if (files) set({ envFiles: files })
        await list()
      }
    }
  })
}
