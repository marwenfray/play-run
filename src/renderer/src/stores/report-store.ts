import { createStore, type StoreApi } from 'zustand/vanilla'
import type { LlmProgressEvent, PlayRunApi } from '../../../shared/ipc'
import type { LlmPreview, ReportView } from '../../../shared/report'
import { llmSettingsSchema } from '../../../shared/schemas'
import type { LlmConfigView, LlmSettings } from '../../../shared/types'

export type ReportTab = 'output' | 'report' | 'summary'

export type ReportState = {
  tab: ReportTab
  /** The run whose report is loaded. */
  runId: string | null
  view: ReportView | null
  preview: LlmPreview | null
  progress: LlmProgressEvent | null
  config: LlmConfigView | null
  settingsOpen: boolean
  error: string | null
  notice: string | null
  showOutput(): void
  /** Switches tab without loading anything, for when no run has finished. */
  showTab(tab: ReportTab): void
  showReport(runId: string): Promise<void>
  showSummary(runId: string): Promise<void>
  openNative(): Promise<void>
  toggleSettings(): Promise<void>
  loadConfig(): Promise<void>
  /** An undefined key keeps the saved one; null removes it. */
  saveConfig(settings: LlmSettings, apiKey?: string | null): Promise<boolean>
  testConnection(): Promise<void>
  requestPreview(): Promise<void>
  confirmSend(): Promise<void>
  dismissPreview(): void
  cancel(): Promise<void>
  reset(): void
}

const closed = {
  tab: 'output' as const,
  runId: null,
  view: null,
  preview: null,
  progress: null,
  error: null,
  notice: null
}

function problemWith(settings: LlmSettings): string | null {
  if (llmSettingsSchema.safeParse(settings).success) return null
  if (!settings.model.trim()) return 'Enter a model name.'
  return 'Enter a server URL: https, or http for this computer only.'
}

export function createReportStore(api: PlayRunApi) {
  const store = createStore<ReportState>()((set, get) => {
    // Answers that arrive after the user moved to another run are dropped.
    const stillOn = (runId: string) => get().runId === runId

    async function open(tab: ReportTab, runId: string): Promise<void> {
      if (!stillOn(runId)) set({ ...closed, runId })
      set({ tab })
      await load(runId)
    }

    async function load(runId: string): Promise<void> {
      const result = await api.report.get(runId)
      if (!stillOn(runId)) return
      if (result.ok) set({ view: result.data })
      else set({ view: null, error: result.error.message })
    }

    return {
      ...closed,
      config: null,
      settingsOpen: false,

      showOutput: () => set({ tab: 'output' }),
      showTab: (tab) => set({ tab }),
      showReport: (runId) => open('report', runId),
      showSummary: (runId) => open('summary', runId),

      async openNative() {
        const { runId } = get()
        if (!runId) return
        const result = await api.report.openNative(runId)
        if (!result.ok) set({ error: result.error.message })
      },

      async toggleSettings() {
        const settingsOpen = !get().settingsOpen
        set({ settingsOpen, notice: null })
        if (settingsOpen) await get().loadConfig()
      },

      async loadConfig() {
        const result = await api.llm.getConfig()
        if (result.ok) set({ config: result.data })
        else set({ error: result.error.message })
      },

      async saveConfig(settings, apiKey) {
        const problem = problemWith(settings)
        if (problem) {
          set({ error: problem, notice: null })
          return false
        }
        const wasExplaining = get().progress !== null
        const result = await api.llm.setConfig(settings, apiKey)
        if (!result.ok) {
          set({ error: result.error.message, notice: null })
          return false
        }
        // The batch ends before the reply, if these settings ended it.
        const stopped = wasExplaining && get().progress === null
        const notice = stopped ? 'Saved. Explaining was stopped.' : 'Saved.'
        set({ config: result.data, error: null, notice })
        return true
      },

      async testConnection() {
        set({ error: null, notice: 'Testing the connection…' })
        const result = await api.llm.test()
        if (result.ok) set({ notice: 'The connection works.' })
        else set({ notice: null, error: result.error.message })
      },

      async requestPreview() {
        const { runId } = get()
        if (!runId) return
        set({ error: null, notice: null })
        const result = await api.llm.preview(runId)
        if (!stillOn(runId)) return
        if (!result.ok) {
          const { code, message } = result.error
          set({ error: message })
          if (code === 'LLM_DISABLED' || code === 'LLM_NOT_CONFIGURED') {
            set({ settingsOpen: true })
            await get().loadConfig()
          }
        } else if (result.data.items.length === 0) {
          set({ error: 'Every failure already has an explanation.' })
        } else {
          set({ preview: result.data, settingsOpen: false })
        }
      },

      async confirmSend() {
        const { runId, preview } = get()
        if (!runId || !preview) return
        const total = preview.items.length
        set({ preview: null, progress: { runId, done: 0, total, state: 'working', error: null } })
        const result = await api.llm.analyze(runId, preview.digest)
        if (!result.ok && stillOn(runId)) set({ progress: null, error: result.error.message })
      },

      dismissPreview: () => set({ preview: null }),

      async cancel() {
        const result = await api.llm.cancel()
        if (!result.ok) set({ error: result.error.message })
      },

      reset() {
        // Nobody could see the answers any more, so stop paying for them.
        if (get().progress) void api.llm.cancel()
        set({ ...closed })
      }
    }
  })

  api.llm.onProgress((event) => {
    const { runId } = store.getState()
    if (event.runId !== runId) return
    store.setState({
      progress: event.state === 'working' ? event : null,
      ...(event.error && { error: event.error })
    })
    void api.report.get(runId).then((result) => {
      if (result.ok && store.getState().runId === runId) store.setState({ view: result.data })
    })
  })

  return store
}

/** A report belongs to one run of one project, so either changing closes it. */
export function followRuns(
  report: StoreApi<ReportState>,
  run: StoreApi<{ generation: number }>,
  workspace: StoreApi<{ workspace: { id: string } | null }>
): void {
  run.subscribe((state, previous) => {
    if (state.generation !== previous.generation) report.getState().reset()
  })
  workspace.subscribe((state, previous) => {
    if (state.workspace?.id !== previous.workspace?.id) report.getState().reset()
  })
}
