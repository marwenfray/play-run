import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  analyzeRun,
  buildPayload,
  collectSecretValues,
  createRedactor,
  destinationOf,
  digestPayload,
  loadScreenshots,
  readAnalyses,
  readRun,
  renderReport,
  summarize,
  type createProvider,
  type LlmConfigStore
} from '../../core'
import { PlayRunError } from '../../shared/errors'
import type { LlmProgressEvent } from '../../shared/ipc'
import type { LlmPreview, ReportView } from '../../shared/report'
import type { LlmConfigView, LlmSettings } from '../../shared/types'

export function createReportService(deps: {
  runsDir: string
  config: LlmConfigStore
  createProvider: typeof createProvider
  openPath(path: string): Promise<string>
  emit(event: LlmProgressEvent): void
  systemEnv: NodeJS.ProcessEnv
  homeDir: string
}) {
  // Set synchronously, so two quick requests cannot both get through.
  let active: { controller: AbortController; done: Promise<void> } | null = null

  // Callers have checked that the id is a UUID, so it cannot leave the runs folder.
  const runDir = (runId: string) => join(deps.runsDir, runId)

  async function readyConfig(): Promise<LlmConfigView> {
    const config = await deps.config.get()
    if (!config.enabled) {
      throw new PlayRunError('LLM_DISABLED', 'Turn on explanations in explanation settings first.')
    }
    if (config.provider === 'anthropic' && !config.hasKey) {
      throw new PlayRunError(
        'LLM_NOT_CONFIGURED',
        'Add an Anthropic API key in explanation settings.'
      )
    }
    return config
  }

  const providerFor = async (settings: LlmSettings) =>
    deps.createProvider(settings, await deps.config.getKey())

  /** Builds exactly what would be sent now: failures that have no explanation yet. */
  async function prepare(runId: string, config: LlmConfigView): Promise<LlmPreview> {
    const dir = runDir(runId)
    const { report, meta } = await readRun(dir)
    const analyses = await readAnalyses(dir)
    const redact = createRedactor({
      workspaceRoot: meta.workspaceRoot,
      homeDir: deps.homeDir,
      secretValues: await collectSecretValues({ meta, systemEnv: deps.systemEnv })
    })
    const tests = report.tests.filter((test) => !analyses[test.id]?.ok)
    const payload = buildPayload({ ...report, tests }, redact)
    const destination = destinationOf(config)
    return {
      destination,
      model: config.model,
      ...payload,
      digest: digestPayload(destination, config.model, payload)
    }
  }

  async function stop(): Promise<void> {
    const running = active
    running?.controller.abort()
    await running?.done
  }

  /** Whether a batch started under the old settings should no longer be sending. */
  function endsBatch(before: LlmSettings, after: LlmSettings, apiKey?: string | null): boolean {
    return (
      !after.enabled ||
      apiKey !== undefined ||
      after.provider !== before.provider ||
      after.baseUrl !== before.baseUrl ||
      after.model !== before.model
    )
  }

  return {
    async setConfig(settings: LlmSettings, apiKey?: string | null): Promise<LlmConfigView> {
      // Stopped before saving, so a new key can never meet the old server.
      if (active && endsBatch(await deps.config.get(), settings, apiKey)) await stop()
      return deps.config.set(settings, apiKey)
    },

    async get(runId: string): Promise<ReportView> {
      const dir = runDir(runId)
      const { report } = await readRun(dir)
      const analyses = await readAnalyses(dir)
      const failed = report.tests.filter((test) => test.outcome === 'failed')
      return {
        html: renderReport(report, {
          analyses,
          screenshots: await loadScreenshots(report, dir)
        }),
        failures: failed.length,
        explained: failed.filter((test) => analyses[test.id]?.ok).length,
        summary: summarize(report)
      }
    },

    async openNative(runId: string): Promise<null> {
      const file = join(runDir(runId), 'html', 'index.html')
      if (!(await stat(file).catch(() => null))) {
        throw new PlayRunError('REPORT_UNAVAILABLE', 'This run has no Playwright report.')
      }
      const problem = await deps.openPath(file)
      if (problem) throw new PlayRunError('REPORT_UNAVAILABLE', problem)
      return null
    },

    async preview(runId: string): Promise<LlmPreview> {
      return prepare(runId, await readyConfig())
    },

    async analyze(runId: string, digest: string): Promise<null> {
      if (active) throw new PlayRunError('LLM_BUSY', 'Explanations are already being written.')
      const controller = new AbortController()
      let release = () => {}
      active = { controller, done: new Promise<void>((resolve) => (release = resolve)) }
      const finish = () => {
        active = null
        release()
      }

      try {
        const config = await readyConfig()
        const preview = await prepare(runId, config)
        if (preview.digest !== digest) {
          throw new PlayRunError(
            'LLM_PREVIEW_STALE',
            'What would be sent has changed since the preview. Preview it again.'
          )
        }
        const provider = await providerFor(config)

        let done = 0
        let total = preview.items.length
        const report = (state: LlmProgressEvent['state'], error: string | null) =>
          deps.emit({ runId, done, total, state, error })

        void analyzeRun({
          runDir: runDir(runId),
          payload: preview,
          provider,
          signal: controller.signal,
          onProgress: (nextDone, nextTotal) => {
            done = nextDone
            total = nextTotal
            report('working', null)
          }
        })
          .then(
            ({ error }) => {
              finish()
              report(controller.signal.aborted ? 'cancelled' : 'finished', error)
            },
            (error: unknown) => {
              finish()
              report('finished', error instanceof Error ? error.message : String(error))
            }
          )
      } catch (error) {
        finish()
        throw error
      }
      return null
    },

    async test(): Promise<null> {
      const provider = await providerFor(await deps.config.get())
      try {
        await provider.test(AbortSignal.timeout(30_000))
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new PlayRunError('LLM_FAILED', message)
      }
      return null
    },

    async cancel(): Promise<null> {
      await stop()
      return null
    },

    cancelAll: stop
  }
}

export type ReportService = ReturnType<typeof createReportService>
