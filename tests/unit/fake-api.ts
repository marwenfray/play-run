import { vi } from 'vitest'
import type { PlayRunApi, RunStatusEvent } from '../../src/shared/ipc'
import {
  DEFAULT_SETTINGS,
  type TestListing,
  type Workspace,
  type WorkspaceSettings
} from '../../src/shared/types'

export const workspaceSettings = (patch: Partial<WorkspaceSettings> = {}): WorkspaceSettings => ({
  baseUrlVar: 'BASE_URL',
  current: DEFAULT_SETTINGS,
  presets: [],
  ...patch
})

export const workspace = (patch: Partial<Workspace> = {}): Workspace => ({
  id: 'a', name: 'a', rootPath: '/a', configPath: '/a/playwright.config.ts',
  configCandidates: ['/a/playwright.config.ts'], trusted: true, playwrightVersion: '1.65.0', ...patch
})

export const listing = (projects: string[]): TestListing => ({ projects, suites: [], errors: [], baseUrlStatus: null })

export const ok = <T>(data: T) => ({ ok: true as const, data })
export const fail = (message: string) => ({
  ok: false as const,
  error: { code: 'UNEXPECTED' as const, message }
})

export function fakeApi() {
  const statusListeners: ((event: RunStatusEvent) => void)[] = []
  const api = {
    preset: {
      list: vi.fn<PlayRunApi['preset']['list']>(async () => ok(workspaceSettings())),
      save: vi.fn<PlayRunApi['preset']['save']>(async () => ok(workspaceSettings())),
      delete: vi.fn<PlayRunApi['preset']['delete']>(async () => ok(workspaceSettings()))
    },
    settings: {
      update: vi.fn<PlayRunApi['settings']['update']>(async () => ok(workspaceSettings()))
    },
    env: {
      listProfiles: vi.fn<PlayRunApi['env']['listProfiles']>(async () => ok([]))
    },
    workspace: {
      pick: vi.fn<PlayRunApi['workspace']['pick']>(async () => ok(workspace())),
      openRecent: vi.fn<PlayRunApi['workspace']['openRecent']>(async (id) => ok(workspace({ id }))),
      listRecent: vi.fn<PlayRunApi['workspace']['listRecent']>(async () => ok([])),
      trust: vi.fn<PlayRunApi['workspace']['trust']>(async (id) => ok(workspace({ id }))),
      listTests: vi.fn<PlayRunApi['workspace']['listTests']>(async () => ok(listing(['alpha'])))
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
  return { api, emit }
}
