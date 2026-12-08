import { createHash } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { basename } from 'node:path'
import { z } from 'zod'
import { PlayRunError } from '../../shared/errors'
import type { RecentWorkspace, Workspace } from '../../shared/types'
import { detectConfigs } from '../workspace/detect-config'
import { resolvePlaywright } from '../workspace/resolve-playwright'
import { createJsonStore } from './json-store'

const MAX_RECENT = 10

const stateSchema = z.object({
  recent: z.array(
    z.object({ id: z.string(), name: z.string(), rootPath: z.string(), lastOpenedAt: z.string() })
  ),
  // Kept separately so trust survives a folder dropping off the recent list.
  trusted: z.array(z.string())
})
type State = z.infer<typeof stateSchema>

const workspaceId = (rootPath: string) =>
  createHash('sha256')
    .update(process.platform === 'win32' ? rootPath.toLowerCase() : rootPath)
    .digest('hex')
    .slice(0, 16)

export function createWorkspaceRegistry(storeFile: string) {
  const store = createJsonStore<State>(storeFile, stateSchema, { recent: [], trusted: [] })
  let queue: Promise<unknown> = Promise.resolve()

  // Read-modify-write must not interleave.
  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task)
    queue = next.catch(() => {})
    return next
  }

  async function describe(rootPath: string, trusted: string[]): Promise<Workspace> {
    const configCandidates = await detectConfigs(rootPath)
    const [configPath] = configCandidates
    if (!configPath) {
      throw new PlayRunError(
        'CONFIG_NOT_FOUND',
        `No playwright.config.ts or playwright.config.js found in ${rootPath}.`
      )
    }
    const { version } = await resolvePlaywright(rootPath)
    const id = workspaceId(rootPath)
    return {
      id,
      name: basename(rootPath),
      rootPath,
      configPath,
      configCandidates,
      trusted: trusted.includes(id),
      playwrightVersion: version
    }
  }

  async function remember(state: State, workspace: Workspace): Promise<void> {
    const { id, name, rootPath } = workspace
    const entry = { id, name, rootPath, lastOpenedAt: new Date().toISOString() }
    state.recent = [entry, ...state.recent.filter((r) => r.id !== id)].slice(0, MAX_RECENT)
    await store.write(state)
  }

  async function lookUp(state: State, id: string): Promise<Workspace> {
    const entry = state.recent.find((r) => r.id === id)
    const exists = entry && (await realpath(entry.rootPath).catch(() => null))
    if (!entry || !exists) {
      throw new PlayRunError('NOT_FOUND', 'That folder is no longer available. Open it again.')
    }
    return describe(entry.rootPath, state.trusted)
  }

  return {
    open: (rootPath: string): Promise<Workspace> =>
      exclusive(async () => {
        const state = await store.read()
        const resolved = await realpath(rootPath).catch(() => {
          throw new PlayRunError('NOT_FOUND', `The folder ${rootPath} does not exist.`)
        })
        const workspace = await describe(resolved, state.trusted)
        await remember(state, workspace)
        return workspace
      }),

    openById: (id: string): Promise<Workspace> =>
      exclusive(async () => {
        const state = await store.read()
        const workspace = await lookUp(state, id)
        await remember(state, workspace)
        return workspace
      }),

    get: (id: string): Promise<Workspace> =>
      exclusive(async () => lookUp(await store.read(), id)),

    listRecent: (): Promise<RecentWorkspace[]> =>
      exclusive(async () => (await store.read()).recent),

    trust: (id: string): Promise<Workspace> =>
      exclusive(async () => {
        const state = await store.read()
        const workspace = await lookUp(state, id)
        if (!state.trusted.includes(id)) state.trusted.push(id)
        await store.write(state)
        return { ...workspace, trusted: true }
      })
  }
}

export type WorkspaceRegistry = ReturnType<typeof createWorkspaceRegistry>
