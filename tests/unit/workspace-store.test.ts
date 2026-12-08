import { describe, expect, it } from 'vitest'
import { createWorkspaceStore } from '../../src/renderer/src/stores/workspace-store'
import { DEFAULT_SETTINGS, type Preset } from '../../src/shared/types'
import { fail, fakeApi, listing, ok, workspace, workspaceSettings } from './fake-api'

const staging: Preset = {
  id: 'p1',
  name: 'staging',
  settings: { ...DEFAULT_SETTINGS, envFile: '.env.staging', baseUrl: 'http://staging.test' }
}
const local: Preset = {
  id: 'p2',
  name: 'local',
  settings: { ...DEFAULT_SETTINGS, baseUrl: 'http://localhost:3000' }
}
const tick = () => new Promise((done) => setImmediate(done))

async function opened(patch: Parameters<typeof workspaceSettings>[0] = {}) {
  const fake = fakeApi()
  fake.api.preset.list.mockResolvedValue(ok(workspaceSettings(patch)))
  const store = createWorkspaceStore(fake.api)
  await store.getState().pick()
  fake.api.workspace.listTests.mockClear()
  return { ...fake, store, state: () => store.getState() }
}

describe('workspace store', () => {
  it('does not list tests before trust, then lists after it', async () => {
    const { api } = fakeApi()
    api.workspace.pick.mockResolvedValueOnce(ok(workspace({ trusted: false })))
    const store = createWorkspaceStore(api)
    await store.getState().pick()
    expect(api.workspace.listTests).not.toHaveBeenCalled()
    await store.getState().trust()
    expect(store.getState().listing?.projects).toEqual(['alpha'])
    expect(store.getState().loading).toBe(false)
  })

  it('keeps the current workspace when the folder dialog is cancelled', async () => {
    const { api, store, state } = await opened()
    api.workspace.pick.mockResolvedValueOnce(ok(null))
    await store.getState().pick()
    expect(state().workspace?.id).toBe('a')
    expect(state().listing).not.toBeNull()
  })

  it('shows the message from a failed result', async () => {
    const { api } = fakeApi()
    api.workspace.openRecent.mockResolvedValueOnce(fail('That folder is gone.'))
    const store = createWorkspaceStore(api)
    await store.getState().openRecent('x')
    expect(store.getState().error).toBe('That folder is gone.')
  })

  it('restores the last used settings and matching preset', async () => {
    const { state } = await opened({ current: staging.settings, presets: [staging, local] })
    expect(state().settings).toEqual(staging.settings)
    expect(state().selectedPresetId).toBe('p1')
  })

  it('never offers a workspace before its saved settings are in', async () => {
    const { api } = fakeApi()
    let release!: () => void
    api.preset.list.mockImplementationOnce(
      () =>
        new Promise(
          (done) => (release = () => done(ok(workspaceSettings({ current: staging.settings }))))
        )
    )
    const store = createWorkspaceStore(api)
    const opening = store.getState().pick()
    await tick()
    // The form and Run button follow `workspace`, so it must not appear with defaults.
    expect(store.getState().workspace).toBeNull()
    release()
    await opening
    expect(store.getState().workspace?.id).toBe('a')
    expect(store.getState().settings).toEqual(staging.settings)
  })

  it('replaces settings when switching workspace', async () => {
    const { api, state } = await opened({ current: staging.settings, presets: [staging] })
    api.preset.list.mockResolvedValueOnce(ok(workspaceSettings()))
    api.workspace.openRecent.mockResolvedValueOnce(ok(workspace({ id: 'b', trusted: false })))
    await state().openRecent('b')
    expect(state()).toMatchObject({
      settings: DEFAULT_SETTINGS,
      presets: [],
      selectedPresetId: null,
      listing: null
    })
  })

  it('applies a preset, saves it as current and re-lists with its environment', async () => {
    const { api, state } = await opened({ presets: [staging] })
    await state().selectPreset('p1')
    expect(state().settings).toEqual(staging.settings)
    expect(api.settings.update).toHaveBeenLastCalledWith('a', { current: staging.settings })
    expect(api.workspace.listTests).toHaveBeenCalledWith('a', {
      envFile: '.env.staging',
      baseUrl: 'http://staging.test',
      browser: null
    })
  })

  it('shows only the latest selection when presets change quickly', async () => {
    const { api, state } = await opened({ presets: [staging, local] })
    let release!: () => void
    api.workspace.listTests
      .mockImplementationOnce(
        () => new Promise((done) => (release = () => done(ok(listing(['stale'])))))
      )
      .mockResolvedValueOnce(ok(listing(['fresh'])))
    const first = state().selectPreset('p1')
    await tick()
    await state().selectPreset('p2')
    release()
    await first
    expect(state().listing?.projects).toEqual(['fresh'])
    expect(state().loading).toBe(false)
  })

  it('re-lists only when env file, base URL or browser changed', async () => {
    const { api, state } = await opened()
    await state().setSettings({ workers: 2, grep: 'x', headed: true })
    expect(api.workspace.listTests).not.toHaveBeenCalled()
    await state().setSettings({ envFile: '.env' })
    await state().setSettings({ baseUrl: 'http://x.test' })
    expect(api.workspace.listTests).toHaveBeenCalledTimes(2)
  })

  it('clears the preset selection when a setting is edited', async () => {
    const { state } = await opened({ presets: [staging] })
    await state().selectPreset('p1')
    await state().setSettings({ workers: 3 })
    expect(state().selectedPresetId).toBeNull()
  })

  it('refuses a base URL that is not http or https', async () => {
    const { api, state } = await opened()
    await state().setSettings({ baseUrl: 'localhost:3000' })
    expect(state().settings.baseUrl).toBeNull()
    expect(state().error).toContain('http')
    expect(api.settings.update).not.toHaveBeenCalled()
  })

  it('keeps a missing env file selected and shows why listing failed', async () => {
    const { api, state } = await opened({ presets: [staging] })
    api.workspace.listTests.mockResolvedValueOnce(fail('The env file ".env.staging" was not found.'))
    await state().selectPreset('p1')
    expect(state().settings.envFile).toBe('.env.staging')
    expect(state().listing).toBeNull()
    expect(state().error).toContain('.env.staging')
  })

  it('drops a browser when the config has projects, and projects that no longer exist', async () => {
    const stale = { ...DEFAULT_SETTINGS, browser: 'firefox' as const, projects: ['alpha', 'gone'] }
    const { state } = await opened({ current: stale })
    expect(state().settings.browser).toBeNull()
    expect(state().settings.projects).toEqual(['alpha'])
  })

  it('saves and selects a preset, then deletes it', async () => {
    const { api, state } = await opened()
    api.preset.save.mockResolvedValueOnce(ok(workspaceSettings({ presets: [local] })))
    await state().savePreset('LOCAL')
    expect(state().selectedPresetId).toBe('p2')
    await state().deletePreset('p2')
    expect(state()).toMatchObject({ presets: [], selectedPresetId: null })
  })

  it('re-lists after the base URL variable changes, and rejects a reserved name', async () => {
    const { api, state } = await opened({ current: local.settings })
    await state().setBaseUrlVar('PATH')
    expect(state().baseUrlVar).toBe('BASE_URL')
    expect(api.workspace.listTests).not.toHaveBeenCalled()
    await state().setBaseUrlVar('APP_URL')
    expect(state().baseUrlVar).toBe('APP_URL')
    expect(api.workspace.listTests).toHaveBeenCalledOnce()
  })

  it('refresh re-reads env files and re-lists', async () => {
    const { api, state } = await opened()
    api.env.listProfiles.mockResolvedValueOnce(ok(['.env.new']))
    await state().refresh()
    expect(state().envFiles).toEqual(['.env.new'])
    expect(api.workspace.listTests).toHaveBeenCalledOnce()
  })
})
