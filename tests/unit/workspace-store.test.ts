import { describe, expect, it } from 'vitest'
import { createWorkspaceStore } from '../../src/renderer/src/stores/workspace-store'
import { fail, fakeApi, listing, ok, workspace } from './fake-api'

describe('workspace store', () => {
  it('does not list tests before trust, then lists after it', async () => {
    const { api } = fakeApi()
    api.workspace.pick.mockResolvedValueOnce(ok(workspace({ trusted: false })))
    const store = createWorkspaceStore(api)
    await store.getState().pick()
    expect(api.workspace.listTests).not.toHaveBeenCalled()
    await store.getState().trust()
    expect(store.getState().workspace?.trusted).toBe(true)
    expect(store.getState().listing?.projects).toEqual(['alpha'])
    expect(store.getState().loading).toBe(false)
  })

  it('keeps the current workspace when the folder dialog is cancelled', async () => {
    const { api } = fakeApi()
    const store = createWorkspaceStore(api)
    await store.getState().pick()
    api.workspace.pick.mockResolvedValueOnce(ok(null))
    await store.getState().pick()
    expect(store.getState().workspace?.id).toBe('a')
    expect(store.getState().listing).not.toBeNull()
  })

  it('resets options and listing when switching workspace', async () => {
    const { api } = fakeApi()
    const store = createWorkspaceStore(api)
    await store.getState().pick()
    store.getState().setOptions({ projects: ['alpha'], headed: true })
    api.workspace.openRecent.mockResolvedValueOnce(ok(workspace({ id: 'b', trusted: false })))
    await store.getState().openRecent('b')
    expect(store.getState().listing).toBeNull()
    expect(store.getState().options).toEqual({
      projects: [], workers: null, headed: false, grep: null, grepInvert: null, browser: null
    })
  })

  it('shows the message from a failed result', async () => {
    const { api } = fakeApi()
    api.workspace.openRecent.mockResolvedValueOnce(fail('That folder is gone.'))
    const store = createWorkspaceStore(api)
    await store.getState().openRecent('x')
    expect(store.getState().error).toBe('That folder is gone.')
  })

  it('ignores a slow test list from a workspace that is no longer open', async () => {
    const { api } = fakeApi()
    let release!: () => void
    api.workspace.listTests.mockImplementationOnce(
      () => new Promise((done) => (release = () => done(ok(listing(['stale'])))))
    )
    const store = createWorkspaceStore(api)
    const first = store.getState().pick()
    await new Promise((done) => setImmediate(done))
    api.workspace.openRecent.mockResolvedValueOnce(ok(workspace({ id: 'b' })))
    await store.getState().openRecent('b')
    release()
    await first
    expect(store.getState().listing?.projects).toEqual(['alpha'])
  })
})
