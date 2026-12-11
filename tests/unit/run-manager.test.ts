import { describe, expect, it, vi } from 'vitest'
import type { RunHandlers, RunResult } from '../../src/core'
import { createRunManager } from '../../src/main/services/run-manager'
import { DEFAULT_SETTINGS, type RunSettings, type Workspace } from '../../src/shared/types'

const options: RunSettings = DEFAULT_SETTINGS
const workspace: Workspace = {
  id: 'w', name: 'w', rootPath: '/w', configPath: '/w/playwright.config.ts',
  configCandidates: [], trusted: true, playwrightVersion: '1.65.0'
}

function setup() {
  let finish!: (result: RunResult) => void
  let handlers!: RunHandlers
  const cancel = vi.fn(async () => finish({ status: 'cancelled', exitCode: null }))
  const startRun = vi.fn(async (_input: unknown, h: RunHandlers) => {
    handlers = h
    h.onStatus('queued')
    const done = new Promise<RunResult>((resolve) => (finish = resolve))
    h.onStatus('running')
    return { done, cancel }
  })
  const events: [string, unknown][] = []
  const manager = createRunManager({
    startRun,
    runsDir: '/runs',
    emit: (channel, payload) => events.push([channel, payload])
  })
  return { manager, startRun, cancel, events, finish: (r: RunResult) => finish(r), handlers: () => handlers }
}

const flush = () => new Promise((done) => setImmediate(done))

describe('run manager', () => {
  it('forwards output and statuses tagged with the run id', async () => {
    const { manager, events, finish, handlers } = setup()
    const { runId } = await manager.start(workspace, options, 'BASE_URL')
    handlers().onOutput('stdout', 'hi')
    finish({ status: 'passed', exitCode: 0 })
    await flush()
    expect(events).toEqual([
      ['run:status', { runId, status: 'queued', exitCode: null }],
      ['run:status', { runId, status: 'running', exitCode: null }],
      ['run:output', { runId, stream: 'stdout', chunk: 'hi' }],
      ['run:status', { runId, status: 'passed', exitCode: 0 }]
    ])
  })

  it('hands the picked tests to the runner, and none when nothing is picked', async () => {
    const picked = [{ file: 'a.spec.ts', line: 3 }]
    const first = setup()
    await first.manager.start(workspace, options, 'BASE_URL', picked)
    expect(first.startRun.mock.calls[0][0]).toMatchObject({ targets: picked })

    const second = setup()
    await second.manager.start(workspace, options, 'BASE_URL')
    expect(second.startRun.mock.calls[0][0]).toMatchObject({ targets: [] })
  })

  it('refuses to run an untrusted workspace', async () => {
    const { manager, startRun } = setup()
    await expect(manager.start({ ...workspace, trusted: false }, options, 'BASE_URL')).rejects.toMatchObject({
      code: 'UNTRUSTED_WORKSPACE'
    })
    expect(startRun).not.toHaveBeenCalled()
  })

  it('allows only one run at a time, then allows the next', async () => {
    const { manager, finish } = setup()
    const first = manager.start(workspace, options, 'BASE_URL')
    await expect(manager.start(workspace, options, 'BASE_URL')).rejects.toMatchObject({ code: 'RUN_IN_PROGRESS' })
    await first
    finish({ status: 'passed', exitCode: 0 })
    await flush()
    await expect(manager.start(workspace, options, 'BASE_URL')).resolves.toBeDefined()
  })

  it('frees the slot when a run fails to start', async () => {
    const { manager, startRun } = setup()
    startRun.mockRejectedValueOnce(new Error('no node'))
    await expect(manager.start(workspace, options, 'BASE_URL')).rejects.toThrow('no node')
    await expect(manager.start(workspace, options, 'BASE_URL')).resolves.toBeDefined()
  })

  it('cancelAll cancels a run that is still starting and resolves', async () => {
    const { manager, cancel } = setup()
    const starting = manager.start(workspace, options, 'BASE_URL')
    await manager.cancelAll()
    expect(cancel).toHaveBeenCalledOnce()
    await starting
    await expect(manager.cancelAll()).resolves.toBeUndefined()
  })

  it('reports the active run until it finishes', async () => {
    const { manager, finish } = setup()
    expect(manager.getActive()).toBeNull()
    const { runId } = await manager.start(workspace, options, 'BASE_URL')
    expect(manager.getActive()).toEqual({ runId, status: 'running' })
    finish({ status: 'passed', exitCode: 0 })
    await flush()
    expect(manager.getActive()).toBeNull()
  })

  it('passes the environment and variable name to the run', async () => {
    const { manager, startRun } = setup()
    const settings = { ...options, envFile: '.env.qa', baseUrl: 'http://qa.test' }
    await manager.start(workspace, settings, 'APP_URL')
    expect(startRun.mock.calls[0]?.[0]).toMatchObject({
      environment: { envFile: '.env.qa', baseUrl: 'http://qa.test' },
      baseUrlVar: 'APP_URL'
    })
  })

  it('ignores a cancel for another run', async () => {
    const { manager, cancel } = setup()
    await manager.start(workspace, options, 'BASE_URL')
    await manager.cancel('old-id')
    expect(cancel).not.toHaveBeenCalled()
  })
})
