// IPC channel names and the renderer-facing API are defined here and nowhere else.
import type { ErrorCode } from './errors'
import type {
  OutputStream,
  RecentWorkspace,
  RunOptions,
  RunStatus,
  TestListing,
  Workspace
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
  runOutput: 'run:output',
  runStatus: 'run:status'
} as const

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string } }

export type RunOutputEvent = { runId: string; stream: OutputStream; chunk: string }
export type RunStatusEvent = { runId: string; status: RunStatus; exitCode: number | null }

export type ActiveRun = { runId: string; status: RunStatus }

export interface PlayRunApi {
  workspace: {
    pick(): Promise<IpcResult<Workspace | null>>
    openRecent(id: string): Promise<IpcResult<Workspace>>
    listRecent(): Promise<IpcResult<RecentWorkspace[]>>
    trust(id: string): Promise<IpcResult<Workspace>>
    listTests(id: string): Promise<IpcResult<TestListing>>
  }
  run: {
    start(workspaceId: string, options: RunOptions): Promise<IpcResult<{ runId: string }>>
    cancel(runId: string): Promise<IpcResult<null>>
    getActive(): Promise<IpcResult<ActiveRun | null>>
    onOutput(callback: (event: RunOutputEvent) => void): () => void
    onStatus(callback: (event: RunStatusEvent) => void): () => void
  }
}
