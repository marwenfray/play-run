// IPC channel names and the renderer-facing API are defined here and nowhere else.
import type { ErrorCode } from './errors'
import type { LlmPreview, ReportView } from './report'
import type {
  Browser,
  Environment,
  LlmConfigView,
  LlmSettings,
  OutputStream,
  RecentWorkspace,
  RunSettings,
  RunTarget,
  RunStatus,
  TestListing,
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
  envListProfiles: 'env:listProfiles',
  runOutput: 'run:output',
  runStatus: 'run:status',
  reportGet: 'report:get',
  reportOpenNative: 'report:openNative',
  llmGetConfig: 'llm:getConfig',
  llmSetConfig: 'llm:setConfig',
  llmTest: 'llm:test',
  llmPreview: 'llm:preview',
  llmAnalyze: 'llm:analyze',
  llmCancel: 'llm:cancel',
  llmProgress: 'llm:progress'
} as const

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string } }

export type RunOutputEvent = { runId: string; stream: OutputStream; chunk: string }
export type RunStatusEvent = { runId: string; status: RunStatus; exitCode: number | null }

export type LlmProgressEvent = {
  runId: string
  done: number
  total: number
  state: 'working' | 'finished' | 'cancelled'
  error: string | null
}

export type ActiveRun = { runId: string; status: RunStatus }

export type ListTarget = Environment & { browser: Browser | null }
export type SettingsPatch = { baseUrlVar?: string; current?: RunSettings }

export interface PlayRunApi {
  report: {
    get(runId: string): Promise<IpcResult<ReportView>>
    openNative(runId: string): Promise<IpcResult<null>>
  }
  llm: {
    getConfig(): Promise<IpcResult<LlmConfigView>>
    /** An undefined key keeps the saved one; null removes it. */
    setConfig(settings: LlmSettings, apiKey?: string | null): Promise<IpcResult<LlmConfigView>>
    test(): Promise<IpcResult<null>>
    preview(runId: string): Promise<IpcResult<LlmPreview>>
    analyze(runId: string, digest: string): Promise<IpcResult<null>>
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
  env: {
    listProfiles(workspaceId: string): Promise<IpcResult<string[]>>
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
