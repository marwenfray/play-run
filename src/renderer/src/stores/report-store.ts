import { createStore, type StoreApi } from 'zustand/vanilla'
import type { LlmProgressEvent, PlayRunApi } from '../../../shared/ipc'
import type { LlmPreview, ReportView } from '../../../shared/report'

export type ReportTab = 'output' | 'report' | 'summary'

export type ReportState = {
  tab: ReportTab
  /** The run whose report is loaded. */
  runId: string | null
  view: ReportView | null
  preview: LlmPreview | null
  progress: LlmProgressEvent | null
  /** The failures the running job is sending: Explain all sends at most 10. */
  sending: string[]
  /** The failure the report should scroll to; seq lets the same one be asked for again. */
  focusTest: { testId: string; seq: number } | null
  error: string | null
  notice: string | null
  showOutput(): void
  /** Switches tab without loading anything, for when no run has finished. */
  showTab(tab: ReportTab): void
  showReport(runId: string): Promise<void>
  showSummary(runId: string): Promise<void>
  openNative(): Promise<void>
  showTest(testId: string): void
  /** Previews one failure, or with null every failure not yet explained. */
  requestPreview(testId: string | null): Promise<void>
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
  sending: [],
  focusTest: null,
  error: null,
  notice: null
}

/** What the report needs from the models: which one is chosen, and a way to set one up. */
export type ModelLink = { activeModelId(): string | null; openSettings(): void }
export function createReportStore(api: PlayRunApi, models: ModelLink) {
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

      showTest: (testId) => set({ focusTest: { testId, seq: (get().focusTest?.seq ?? 0) + 1 } }),

      async requestPreview(testId) {
        const { runId } = get()
        if (!runId) return
        set({ error: null, notice: null })
        const modelId = models.activeModelId()
        if (!modelId) {
          set({ error: 'Add a model in Settings.' })
          models.openSettings()
          return
        }
        const result = await api.llm.preview(runId, modelId, testId)
        if (!stillOn(runId)) return
        if (!result.ok) {
          const { code, message } = result.error
          set({ error: message })
          if (code === 'LLM_NO_MODEL' || code === 'LLM_NOT_CONFIGURED') models.openSettings()
        } else if (result.data.items.length === 0) {
          set({ error: 'Every failure already has an explanation.' })
        } else {
          set({ preview: result.data })
        }
      },
      async confirmSend() {
        const { runId, preview } = get()
        if (!runId || !preview) return
        const total = preview.items.length
        const { testId, modelId, digest } = preview
        set({
          preview: null,
          sending: preview.items.map((item) => item.testId),
          progress: { runId, testId, done: 0, total, state: 'working', error: null }
        })
        // The model and test the user saw in the preview, whatever is selected now.
        const result = await api.llm.analyze(runId, modelId, digest, testId)
        if (!result.ok && stillOn(runId)) set({ progress: null, sending: [], error: result.error.message })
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
      ...(event.state !== 'working' && { sending: [] }),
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
