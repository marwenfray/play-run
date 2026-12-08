import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PlayRunError } from '../../shared/errors'
import type { Browser, Environment, TestListing } from '../../shared/types'
import { buildEnvironment, setEnv } from '../runner/build-environment'
import { killTree } from '../runner/kill-tree'
import { resolveNode } from '../runner/resolve-node'
import { baseUrlStatus } from './base-url-status'
import { parseListing } from './parse-listing'
import { resolvePlaywright } from './resolve-playwright'

const STDERR_TAIL = 8000

export type ListInput = {
  workspaceRoot: string
  configPath: string
  env?: NodeJS.ProcessEnv
  environment?: Environment
  baseUrlVar?: string
  browser?: Browser | null
  timeoutMs?: number
  signal?: AbortSignal
}

export async function listTests(input: ListInput): Promise<TestListing> {
  const { workspaceRoot, configPath, timeoutMs = 60_000, signal } = input
  const systemEnv = input.env ?? process.env
  const environment = input.environment ?? { envFile: null, baseUrl: null }
  const { cliPath } = await resolvePlaywright(workspaceRoot)
  const node = await resolveNode(systemEnv)
  const env = await buildEnvironment({
    rootPath: workspaceRoot,
    environment,
    baseUrlVar: input.baseUrlVar ?? 'BASE_URL',
    systemEnv
  })

  // A file, because anything the config logs would corrupt stdout.
  const dir = await mkdtemp(join(tmpdir(), 'playrun-listing-'))
  const resultsFile = join(dir, 'list.json')
  try {
    setEnv(env, 'PLAYWRIGHT_JSON_OUTPUT_NAME', resultsFile)
    setEnv(env, 'PLAYWRIGHT_JSON_OUTPUT_FILE', resultsFile)
    setEnv(env, 'ELECTRON_RUN_AS_NODE', undefined)
    const stopped = () => new PlayRunError('LIST_FAILED', 'Listing tests was stopped.')
    if (signal?.aborted) throw stopped()

    const child = spawn(
      node,
      [
        cliPath,
        'test',
        `--config=${configPath}`,
        '--list',
        '--reporter=json',
        ...(input.browser ? [`--browser=${input.browser}`] : [])
      ],
      {
        cwd: workspaceRoot,
        env,
        detached: process.platform !== 'win32',
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe']
      }
    )

    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => (stderr = (stderr + chunk).slice(-STDERR_TAIL)))

    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      void killTree(child, 1000)
    }, timeoutMs)

    const onAbort = () => void killTree(child, 1000)
    signal?.addEventListener('abort', onAbort)

    await new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('close', () => resolve())
    }).finally(() => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    })

    if (signal?.aborted) throw stopped()

    if (timedOut) {
      throw new PlayRunError('LIST_FAILED', `Listing tests timed out after ${timeoutMs / 1000} s.`)
    }
    const json = await readFile(resultsFile, 'utf8').catch(() => null)
    if (!json) {
      // A saved browser choice outlives a config that has since gained projects.
      if (input.browser && stderr.includes('Cannot use --browser')) {
        return listTests({ ...input, browser: null })
      }
      throw new PlayRunError('LIST_FAILED', stderr.trim() || 'Playwright produced no test list.')
    }
    const report: unknown = JSON.parse(json)
    const listing = parseListing(report)
    if (environment.baseUrl) listing.baseUrlStatus = baseUrlStatus(report, environment.baseUrl)
    return listing
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
