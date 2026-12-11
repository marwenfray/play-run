import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { RunSession, startRun } from '../../core'
import { PlayRunError } from '../../shared/errors'
import {
  CHANNELS,
  type ActiveRun,
  type RunOutputEvent,
  type RunStatusEvent
} from '../../shared/ipc'
import type { RunSettings, RunTarget, Workspace } from '../../shared/types'

export function createRunManager(deps: {
  startRun: typeof startRun
  runsDir: string
  emit(channel: string, payload: RunOutputEvent | RunStatusEvent): void
}) {
  // Set synchronously, so two quick starts cannot both get through.
  let active: { runId: string; session: Promise<RunSession> } | null = null
  let currentStatus: ActiveRun['status'] = 'queued'

  async function start(
    workspace: Workspace,
    settings: RunSettings,
    baseUrlVar: string,
    targets: RunTarget[] = []
  ): Promise<{ runId: string }> {
    if (!workspace.trusted) {
      throw new PlayRunError('UNTRUSTED_WORKSPACE', 'Trust this folder before running its tests.')
    }
    if (active) throw new PlayRunError('RUN_IN_PROGRESS', 'A test run is already in progress.')

    const runId = randomUUID()
    const status = (value: RunStatusEvent['status'], exitCode: number | null) => {
      currentStatus = value
      deps.emit(CHANNELS.runStatus, { runId, status: value, exitCode })
    }
    currentStatus = 'queued'

    const session = deps.startRun(
      {
        workspaceRoot: workspace.rootPath,
        configPath: workspace.configPath,
        runDir: join(deps.runsDir, runId),
        options: settings,
        targets,
        environment: { envFile: settings.envFile, baseUrl: settings.baseUrl },
        baseUrlVar
      },
      {
        onOutput: (stream, chunk) => deps.emit(CHANNELS.runOutput, { runId, stream, chunk }),
        // Final statuses are sent from `done`, which also knows the exit code.
        onStatus: (value) => {
          if (value === 'queued' || value === 'running') status(value, null)
        }
      }
    )
    active = { runId, session }

    try {
      const { done } = await session
      void done.then((result) => {
        active = null
        status(result.status, result.exitCode)
      })
    } catch (error) {
      active = null
      throw error
    }
    return { runId }
  }

  async function stop(run: { session: Promise<RunSession> }): Promise<void> {
    const session = await run.session.catch(() => null)
    if (!session) return
    await session.cancel()
    await session.done
  }

  return {
    start,
    getActive: (): ActiveRun | null =>
      active ? { runId: active.runId, status: currentStatus } : null,
    async cancel(runId: string): Promise<void> {
      if (active?.runId === runId) await stop(active)
    },
    async cancelAll(): Promise<void> {
      if (active) await stop(active)
    }
  }
}

export type RunManager = ReturnType<typeof createRunManager>
