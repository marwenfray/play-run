// IPC channel names and the renderer-facing API are defined here and nowhere else.
import type { ErrorCode } from './errors'
import type { LlmPreview, ReportView } from './report'
import type {
  Browser,
  ModelInput,
  ModelsView,
  OutputStream,
  RecentWorkspace,
  RunSettings,
  RunTarget,
  RunStatus,
  TestListing,
  Theme,
  Workspace,
  WorkspaceSettings
} from './types'

export const CHANNELS = {
  workspacePick: 'workspace:pick',
  workspaceOpenRecent: 'workspace:openRecent',
  workspaceListRecent: 'workspace:listRecent',
  workspaceTrust: 'workspace:trust',
  workspaceListTests: 'workspace:listTests',
  runStart: 'run:start',
  runCancel: 'run:cancel',
  runGetActive: 'run:getActive',
  presetList: 'preset:list',
  presetSave: 'preset:save',
  presetDelete: 'preset:delete',
  settingsUpdate: 'settings:update',
  runOutput: 'run:output',
  runStatus: 'run:status',
  reportGet: 'report:get',
  reportOpenNative: 'report:openNative',
  modelsList: 'models:list',
  modelsSave: 'models:save',
  modelsDelete: 'models:delete',
  modelsSetActive: 'models:setActive',
  llmTest: 'llm:test',
  llmPreview: 'llm:preview',
  llmAnalyze: 'llm:analyze',
  llmCancel: 'llm:cancel',
  llmProgress: 'llm:progress',
  themeSet: 'theme:set'
} as const

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string } }

export type RunOutputEvent = { runId: string; stream: OutputStream; chunk: string }
export type RunStatusEvent = { runId: string; status: RunStatus; exitCode: number | null }

export type LlmProgressEvent = {
  runId: string
  /** The one failure being explained, or null for all of them. */
  testId: string | null
  done: number
  total: number
  state: 'working' | 'finished' | 'cancelled'
  error: string | null
}

export type ActiveRun = { runId: string; status: RunStatus }

export type ListTarget = { browser: Browser | null }
export type SettingsPatch = { current?: RunSettings }

export interface PlayRunApi {
  theme: {
    /** Sets the colour scheme for the whole window, the report frame included. */
    set(theme: Theme): Promise<IpcResult<null>>
  }
  report: {
    get(runId: string): Promise<IpcResult<ReportView>>
    openNative(runId: string): Promise<IpcResult<null>>
  }
  models: {
    list(): Promise<IpcResult<ModelsView>>
    /** An undefined key keeps the saved one; null removes it. */
    save(model: ModelInput, apiKey?: string | null): Promise<IpcResult<ModelsView>>
    delete(id: string): Promise<IpcResult<ModelsView>>
    setActive(id: string | null): Promise<IpcResult<ModelsView>>
  }
  llm: {
    test(modelId: string): Promise<IpcResult<null>>
    /** A null test id previews every failure that has no explanation yet. */
    preview(runId: string, modelId: string, testId: string | null): Promise<IpcResult<LlmPreview>>
    analyze(
      runId: string,
      modelId: string,
      digest: string,
      testId: string | null
    ): Promise<IpcResult<null>>
    cancel(): Promise<IpcResult<null>>
    onProgress(callback: (event: LlmProgressEvent) => void): () => void
  }
  preset: {
    list(workspaceId: string): Promise<IpcResult<WorkspaceSettings>>
    save(
      workspaceId: string,
      name: string,
      settings: RunSettings
    ): Promise<IpcResult<WorkspaceSettings>>
    delete(workspaceId: string, presetId: string): Promise<IpcResult<WorkspaceSettings>>
  }
  settings: {
    update(workspaceId: string, patch: SettingsPatch): Promise<IpcResult<WorkspaceSettings>>
  }
  workspace: {
    pick(): Promise<IpcResult<Workspace | null>>
    openRecent(id: string): Promise<IpcResult<Workspace>>
    listRecent(): Promise<IpcResult<RecentWorkspace[]>>
    trust(id: string): Promise<IpcResult<Workspace>>
    listTests(id: string, target: ListTarget): Promise<IpcResult<TestListing>>
  }
  run: {
    start(
      workspaceId: string,
      settings: RunSettings,
      targets?: RunTarget[]
    ): Promise<IpcResult<{ runId: string }>>
    cancel(runId: string): Promise<IpcResult<null>>
    getActive(): Promise<IpcResult<ActiveRun | null>>
    onOutput(callback: (event: RunOutputEvent) => void): () => void
    onStatus(callback: (event: RunStatusEvent) => void): () => void
  }
}
