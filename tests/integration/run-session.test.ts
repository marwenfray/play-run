import { existsSync } from 'node:fs'
import { cp, mkdtemp, readFile, rm, symlink, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveNode } from '../../src/core/runner/resolve-node'
import { startRun } from '../../src/core/runner/run-session'
import type { RunStatus } from '../../src/shared/types'

const fixture = resolve('tests/fixtures/sample-pw-project')
let tmp: string
beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'playrun-run-'))
})
afterEach(async () => {
  await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

async function run(grep: string, options: { root?: string; env?: NodeJS.ProcessEnv } = {}) {
  const root = options.root ?? fixture
  const output = { stdout: '', stderr: '' }
  const statuses: RunStatus[] = []
  const session = await startRun(
    {
      workspaceRoot: root,
      configPath: join(root, 'playwright.config.ts'),
      runDir: join(tmp, 'run'),
      options: {
        projects: ['alpha'], workers: 1, headed: false, grep, grepInvert: null, browser: null
      },
      env: options.env
    },
    {
      onOutput: (stream, chunk) => (output[stream] += chunk),
      onStatus: (status) => statuses.push(status)
    }
  )
  return { session, output, statuses }
}

async function waitFor<T>(read: () => Promise<T | null>, ms = 20_000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const value = await read()
    if (value !== null) return value
    if (Date.now() > end) throw new Error('timed out waiting')
    await new Promise((done) => setTimeout(done, 100))
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('startRun', () => {
  it('passes', async () => {
    const { session, statuses, output } = await run('passes')
    expect(await session.done).toEqual({ status: 'passed', exitCode: 0 })
    expect(statuses).toEqual(['queued', 'running', 'passed'])
    expect(existsSync(join(tmp, 'run', 'results.json')), output.stderr).toBe(true)
    expect(existsSync(join(tmp, 'run', 'html', 'index.html'))).toBe(true)
  })

  it('fails with colored output', async () => {
    const { session, output } = await run('fails')
    expect(await session.done).toEqual({ status: 'failed', exitCode: 1 })
    expect(output.stdout).toContain('\u001b[')
    // The report needs to know where the run happened.
    const meta = JSON.parse(await readFile(join(tmp, 'run', 'run.json'), 'utf8'))
    expect(meta).toEqual({ workspaceRoot: fixture, envFile: null })
  })

  it('cancels and leaves no processes', async () => {
    const pidFile = join(tmp, 'worker.pid')
    const { session } = await run('slow', { env: { ...process.env, PID_FILE: pidFile } })
    const workerPid = await waitFor(async () => {
      const text = await readFile(pidFile, 'utf8').catch(() => '')
      return text ? Number(text) : null
    })
    expect(isAlive(workerPid)).toBe(true)

    await session.cancel()

    expect((await session.done).status).toBe('cancelled')
    await waitFor(async () => (isAlive(workerPid) ? null : true), 10_000)
  })

  it('runs from a path with spaces, & () and é', async () => {
    const root = join(tmp, 'a b & (c) é')
    await cp(fixture, root, { recursive: true })
    const link = join(root, 'node_modules')
    await symlink(resolve('node_modules'), link, 'junction')
    try {
      const { session, output } = await run('passes', { root })
      expect((await session.done).status, output.stdout + output.stderr).toBe('passed')
    } finally {
      // Remove the link itself so cleanup can never reach the real node_modules.
      await unlink(link)
    }
  })
})

describe('resolveNode', () => {
  it.runIf(process.platform === 'win32')('reports a missing node', async () => {
    await expect(resolveNode({ PATH: '' })).rejects.toMatchObject({ code: 'NODE_NOT_FOUND' })
  })

  it('ignores relative PATH entries', async () => {
    const real = await resolveNode(process.env)
    expect(real).toMatch(/node(\.exe)?$/i)
    if (process.platform === 'win32') {
      await expect(resolveNode({ PATH: '.' })).rejects.toMatchObject({ code: 'NODE_NOT_FOUND' })
    }
  })
})
