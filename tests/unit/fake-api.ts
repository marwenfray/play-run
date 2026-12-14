import { vi } from 'vitest'
import type { LlmProgressEvent, PlayRunApi, RunStatusEvent } from '../../src/shared/ipc'
import type { LlmPreview, ReportView } from '../../src/shared/report'
import {
  DEFAULT_SETTINGS,
  type ModelsView,
  type ModelView,
  type TestListing,
  type Workspace,
  type WorkspaceSettings
} from '../../src/shared/types'

/** A report view with nothing in its summary. */
export const reportView = (patch: Partial<ReportView> = {}): ReportView => ({
  html: '<p>report</p>',
  failures: 1,
  explained: 0,
  failed: [{ testId: 't1', title: 'a.spec.ts › pays', explainedBy: null, error: null }],
  summary: {
    total: 0,
    counts: { passed: 0, failed: 0, flaky: 0, skipped: 0 },
    elapsedMs: 0,
    testTimeMs: 0,
    lanes: 0,
    rows: []
  },
  ...patch
})

export const workspaceSettings = (patch: Partial<WorkspaceSettings> = {}): WorkspaceSettings => ({
  current: DEFAULT_SETTINGS,
  presets: [],
  ...patch
})

export const workspace = (patch: Partial<Workspace> = {}): Workspace => ({
  id: 'a', name: 'a', rootPath: '/a', configPath: '/a/playwright.config.ts',
  configCandidates: ['/a/playwright.config.ts'], trusted: true, playwrightVersion: '1.65.0', ...patch
})

export const listing = (projects: string[]): TestListing => ({ projects, suites: [], errors: [] })

export const ok = <T>(data: T) => ({ ok: true as const, data })
export const fail = (message: string) => ({
  ok: false as const,
  error: { code: 'UNEXPECTED' as const, message }
})

export const MODEL_ID = '11111111-1111-4111-8111-111111111111'
export const OTHER_MODEL_ID = '22222222-2222-4222-8222-222222222222'

export const modelView = (patch: Partial<ModelView> = {}): ModelView => ({
  id: MODEL_ID, name: 'Claude', preset: 'anthropic', provider: 'anthropic',
  model: 'claude-opus-5-5', baseUrl: null, hasKey: true, ...patch
})

export const modelsView = (patch: Partial<ModelsView> = {}): ModelsView => ({
  models: [modelView()], activeId: MODEL_ID, canStoreKey: true, ...patch
})

export const llmPreview = (patch: Partial<LlmPreview> = {}): LlmPreview => ({
  destination: 'https://api.anthropic.com', model: 'claude-opus-5-5', system: 'sys',
  items: [{ testId: 't1', title: 'pays', text: 'Test: pays' }], omitted: 0, digest: 'd1',
  modelId: MODEL_ID, modelName: 'Claude', testId: null, ...patch
})

export function fakeApi() {
  const progressListeners: ((event: LlmProgressEvent) => void)[] = []
  const statusListeners: ((event: RunStatusEvent) => void)[] = []
  const api = {
    theme: {
      set: vi.fn<PlayRunApi['theme']['set']>(async () => ok(null))
    },
    preset: {
      list: vi.fn<PlayRunApi['preset']['list']>(async () => ok(workspaceSettings())),
      save: vi.fn<PlayRunApi['preset']['save']>(async () => ok(workspaceSettings())),
      delete: vi.fn<PlayRunApi['preset']['delete']>(async () => ok(workspaceSettings()))
    },
    settings: {
      update: vi.fn<PlayRunApi['settings']['update']>(async () => ok(workspaceSettings()))
    },
    workspace: {
      pick: vi.fn<PlayRunApi['workspace']['pick']>(async () => ok(workspace())),
      openRecent: vi.fn<PlayRunApi['workspace']['openRecent']>(async (id) => ok(workspace({ id }))),
      listRecent: vi.fn<PlayRunApi['workspace']['listRecent']>(async () => ok([])),
      trust: vi.fn<PlayRunApi['workspace']['trust']>(async (id) => ok(workspace({ id }))),
      listTests: vi.fn<PlayRunApi['workspace']['listTests']>(async () => ok(listing(['alpha'])))
    },
    report: {
      get: vi.fn<PlayRunApi['report']['get']>(async () =>
        ok(reportView())
      ),
      openNative: vi.fn<PlayRunApi['report']['openNative']>(async () => ok(null))
    },
    models: {
      list: vi.fn<PlayRunApi['models']['list']>(async () => ok(modelsView())),
      save: vi.fn<PlayRunApi['models']['save']>(async () => ok(modelsView())),
      delete: vi.fn<PlayRunApi['models']['delete']>(async () => ok(modelsView({ models: [], activeId: null }))),
      setActive: vi.fn<PlayRunApi['models']['setActive']>(async (id) => ok(modelsView({ activeId: id })))
    },
    llm: {
      test: vi.fn<PlayRunApi['llm']['test']>(async () => ok(null)),
      preview: vi.fn<PlayRunApi['llm']['preview']>(async () => ok(llmPreview())),
      analyze: vi.fn<PlayRunApi['llm']['analyze']>(async () => ok(null)),
      cancel: vi.fn<PlayRunApi['llm']['cancel']>(async () => ok(null)),
      onProgress: (callback: (event: LlmProgressEvent) => void) => {
        progressListeners.push(callback)
        return () => {}
      }
    },
    run: {
      start: vi.fn<PlayRunApi['run']['start']>(async () => ok({ runId: 'r1' })),
      cancel: vi.fn<PlayRunApi['run']['cancel']>(async () => ok(null)),
      getActive: vi.fn<PlayRunApi['run']['getActive']>(async () => ok(null)),
      onOutput: () => () => {},
      onStatus: (callback: (event: RunStatusEvent) => void) => {
        statusListeners.push(callback)
        return () => {}
      }
    }
  }
  const emit = (runId: string, status: RunStatusEvent['status']) =>
    statusListeners.forEach((listener) => listener({ runId, status, exitCode: null }))
  const progress = (event: Partial<LlmProgressEvent> = {}) =>
    progressListeners.forEach((listener) =>
      listener({ runId: 'r1', testId: null, done: 0, total: 1, state: 'working', error: null, ...event })
    )
  return { api, emit, progress }
}
