import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { OutputStream, RunOptions, RunStatus } from '../../shared/types'
import { resolvePlaywright } from '../workspace/resolve-playwright'
import { buildTestCommand } from './build-args'
import { killTree } from './kill-tree'
import { resolveNode } from './resolve-node'

export type RunInput = {
  workspaceRoot: string
  configPath: string
  runDir: string
  options: RunOptions
  env?: NodeJS.ProcessEnv
  columns?: number
}

export type RunHandlers = {
  onOutput(stream: OutputStream, chunk: string): void
  onStatus(status: RunStatus): void
}

export type RunResult = { status: RunStatus; exitCode: number | null }

export type RunSession = { done: Promise<RunResult>; cancel(): Promise<void> }

// How long output may keep arriving after the process itself has exited.
const DRAIN_MS = 5000

export async function startRun(input: RunInput, handlers: RunHandlers): Promise<RunSession> {
  handlers.onStatus('queued')
  const baseEnv = input.env ?? process.env
  const { cliPath } = await resolvePlaywright(input.workspaceRoot)
  const node = await resolveNode(baseEnv)
  await mkdir(input.runDir, { recursive: true })
  const { args, env } = buildTestCommand({ ...input, cliPath, baseEnv })

  const child = spawn(node, args, {
    cwd: input.workspaceRoot,
    env,
    detached: process.platform !== 'win32',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let cancelled = false

  for (const stream of ['stdout', 'stderr'] as const) {
    // Decoding here keeps multibyte characters from being split between chunks.
    child[stream].setEncoding('utf8')
    child[stream].on('data', (chunk: string) => handlers.onOutput(stream, chunk))
  }

  const done = new Promise<RunResult>((resolve) => {
    let drainTimer: NodeJS.Timeout | undefined
    const finish = (status: RunStatus, exitCode: number | null) => {
      clearTimeout(drainTimer)
      handlers.onStatus(status)
      resolve({ status, exitCode })
    }
    child.once('error', (error) => {
      handlers.onOutput('stderr', `${error.message}\n`)
      finish('error', null)
    })
    // A stray grandchild can hold the pipes open and stop "close" from firing.
    child.once('exit', () => {
      drainTimer = setTimeout(() => {
        child.stdout.destroy()
        child.stderr.destroy()
      }, DRAIN_MS)
    })
    child.once('close', (exitCode) => {
      if (cancelled) finish('cancelled', exitCode)
      else if (exitCode === 0) finish('passed', exitCode)
      else if (exitCode === 1 && existsSync(join(input.runDir, 'results.json')))
        finish('failed', exitCode)
      else finish('error', exitCode)
    })
  })

  handlers.onStatus('running')

  return {
    done,
    async cancel() {
      if (child.exitCode !== null || child.signalCode !== null) return
      cancelled = true
      await killTree(child)
    }
  }
}
