import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startRun } from '../../src/core/runner/run-session'
import { listTests } from '../../src/core/workspace/list-tests'
import type { Environment, RunOptions } from '../../src/shared/types'

let root: string
let configPath: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'playrun-envrun-'))
  configPath = join(root, 'playwright.config.ts')
  await symlink(resolve('node_modules'), join(root, 'node_modules'), 'junction')
  await mkdir(join(root, 'tests'))
  await writeFile(
    join(root, 'tests', 'env.spec.ts'),
    "import { expect, test } from '@playwright/test'\ntest('target', () => { expect(process.env.TARGET).toBe('staging') })\n"
  )
  await config('')
})
afterEach(async () => {
  await unlink(join(root, 'node_modules'))
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

const config = (extra: string) =>
  writeFile(configPath, `export default { testDir: './tests', ${extra} }\n`)
const staging: Environment = { envFile: '.env.staging', baseUrl: null }
const list = (patch: Partial<Parameters<typeof listTests>[0]> = {}) =>
  listTests({ workspaceRoot: root, configPath, ...patch })

async function run(options: Partial<RunOptions> = {}, environment: Environment = staging) {
  let output = ''
  const session = await startRun(
    {
      workspaceRoot: root,
      configPath,
      runDir: join(root, 'run'),
      options: {
        projects: [], workers: 1, headed: false, grep: null, grepInvert: null, browser: null,
        ...options
      },
      environment
    },
    { onOutput: (_stream, chunk) => (output += chunk), onStatus: () => {} }
  )
  return { ...(await session.done), output }
}

describe('environments', () => {
  it('reports whether the config picked up the base URL', async () => {
    const environment = { envFile: null, baseUrl: 'http://app.test' }
    await config('use: { baseURL: process.env.APP_URL }')
    expect((await list({ environment, baseUrlVar: 'APP_URL' })).baseUrlStatus).toBe('applied')
    expect((await list({ environment })).baseUrlStatus).toBe('ignored')
    expect((await list()).baseUrlStatus).toBeNull()
  })

  it('loads a config that depends on the env file', async () => {
    await config('projects: [{ name: process.env.PROJECT_NAME }]')
    await writeFile(join(root, '.env.staging'), 'PROJECT_NAME=from-file\n')
    expect((await list({ environment: staging })).projects).toEqual(['from-file'])
  })

  it('gives the run the env file values', async () => {
    await writeFile(join(root, '.env.staging'), 'TARGET=staging\n')
    const result = await run()
    expect(result.status, result.output).toBe('passed')
  })

  it('keeps node and reports working whatever the env file says', async () => {
    await writeFile(
      join(root, '.env.staging'),
      'TARGET=staging\nPATH=nowhere\nforce_color=0\nPLAYWRIGHT_JSON_OUTPUT_FILE=stolen.json\n'
    )
    const result = await run()
    expect(result.status, result.output).toBe('passed')
    expect(existsSync(join(root, 'run', 'results.json'))).toBe(true)
    expect(existsSync(join(root, 'stolen.json'))).toBe(false)
  })

  it('fails to start without the named env file', async () => {
    await expect(run()).rejects.toMatchObject({ code: 'ENV_FILE_UNAVAILABLE' })
  })

  it('lists and runs with a browser when the config has no projects', async () => {
    await writeFile(join(root, '.env.staging'), 'TARGET=staging\n')
    expect((await list({ browser: 'firefox' })).errors).toEqual([])
    expect((await run({ browser: 'firefox' })).status).toBe('passed')
  })

  it('drops a leftover browser choice when listing a config with projects', async () => {
    await config("projects: [{ name: 'only' }]")
    expect((await list({ browser: 'firefox' })).projects).toEqual(['only'])
  })

  it('reports a filter that matches nothing as error, not failed', async () => {
    const result = await run({ grep: 'nothing-has-this-name' }, { envFile: null, baseUrl: null })
    expect(result.status).toBe('error')
  })

  it('applies grep-invert', async () => {
    await writeFile(join(root, '.env.staging'), 'TARGET=staging\n')
    expect((await run({ grepInvert: 'target' })).status).toBe('error')
  })
})
