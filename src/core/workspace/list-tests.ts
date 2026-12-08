import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PlayRunError } from '../../shared/errors'
import type { TestListing } from '../../shared/types'
import { killTree } from '../runner/kill-tree'
import { resolveNode } from '../runner/resolve-node'
import { parseListing } from './parse-listing'
import { resolvePlaywright } from './resolve-playwright'

const STDERR_TAIL = 4000

export async function listTests(input: {
  workspaceRoot: string
  configPath: string
  env?: NodeJS.ProcessEnv
  timeoutMs?: number
  signal?: AbortSignal
}): Promise<TestListing> {
  const { workspaceRoot, configPath, timeoutMs = 60_000, signal } = input
  const baseEnv = input.env ?? process.env
  const { cliPath } = await resolvePlaywright(workspaceRoot)
  const node = await resolveNode(baseEnv)

  // A file, because anything the config logs would corrupt stdout.
  const dir = await mkdtemp(join(tmpdir(), 'playrun-listing-'))
  const resultsFile = join(dir, 'list.json')
  try {
    const env: NodeJS.ProcessEnv = {
      ...baseEnv,
      PLAYWRIGHT_JSON_OUTPUT_NAME: resultsFile,
      PLAYWRIGHT_JSON_OUTPUT_FILE: resultsFile
    }
    delete env.ELECTRON_RUN_AS_NODE
    const stopped = () => new PlayRunError('LIST_FAILED', 'Listing tests was stopped.')
    if (signal?.aborted) throw stopped()

    const child = spawn(
      node,
      [cliPath, 'test', `--config=${configPath}`, '--list', '--reporter=json'],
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
      throw new PlayRunError('LIST_FAILED', stderr.trim() || 'Playwright produced no test list.')
    }
    return parseListing(JSON.parse(json))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
