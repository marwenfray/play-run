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
  type ModelsStore
} from '../../core'
import { PlayRunError } from '../../shared/errors'
import type { LlmProgressEvent } from '../../shared/ipc'
import { presetById } from '../../shared/model-presets'
import type { LlmPreview, ReportView } from '../../shared/report'
import type { ModelInput, ModelProfile, ModelsView } from '../../shared/types'

export function createReportService(deps: {
  runsDir: string
  models: ModelsStore
  createProvider: typeof createProvider
  openPath(path: string): Promise<string>
  emit(event: LlmProgressEvent): void
  systemEnv: NodeJS.ProcessEnv
  homeDir: string
}) {
  // Set synchronously, so two quick requests cannot both get through.
  let active: { controller: AbortController; done: Promise<void>; modelId: string } | null = null

  // Callers have checked that the id is a UUID, so it cannot leave the runs folder.
  const runDir = (runId: string) => join(deps.runsDir, runId)

  /** The model, checked to have what it needs to be used. */
  async function readyModel(modelId: string): Promise<ModelProfile> {
    const model = await deps.models.get(modelId)
    if (!model) throw new PlayRunError('LLM_NO_MODEL', 'Add a model in Settings.')
    const needsKey = presetById(model.preset)?.key === 'required' || model.provider === 'anthropic'
    if (needsKey && (await deps.models.getKey(modelId)) === null) {
      throw new PlayRunError('LLM_NOT_CONFIGURED', `Add an API key for ${model.name} in Settings.`)
    }
    return model
  }

  /**
   * Builds exactly what would be sent now: the one failure asked for, or every
   * failure that has no explanation yet.
   */
  async function prepare(runId: string, model: ModelProfile, testId: string | null): Promise<LlmPreview> {
    const dir = runDir(runId)
    const { report, meta } = await readRun(dir)
    const analyses = await readAnalyses(dir)
    const redact = createRedactor({
      workspaceRoot: meta.workspaceRoot,
      homeDir: deps.homeDir,
      secretValues: await collectSecretValues({ meta, systemEnv: deps.systemEnv })
    })
    let tests
    if (testId === null) {
      tests = report.tests.filter((test) => !analyses[test.id]?.explanation)
    } else {
      tests = report.tests.filter((test) => test.id === testId && test.outcome === 'failed')
      if (tests.length === 0) {
        throw new PlayRunError('TEST_NOT_FOUND', 'That failure is not in this run.')
      }
    }
    const payload = buildPayload({ ...report, tests }, redact)
    const destination = destinationOf(model)
    return {
      destination,
      model: model.model,
      modelId: model.id,
      modelName: model.name,
      testId,
      ...payload,
      digest: digestPayload(model.id, destination, model.model, payload)
    }
  }

  const stale = () =>
    new PlayRunError(
      'LLM_PREVIEW_STALE',
      'What would be sent has changed since the preview. Preview it again.'
    )

  async function stop(): Promise<void> {
    const running = active
    running?.controller.abort()
    await running?.done
  }

  /** Stopped before the change, so a new key can never meet the old server. */
  async function stopIfUsing(modelId: string): Promise<void> {
    if (active?.modelId === modelId) await stop()
  }

  return {
    async saveModel(input: ModelInput, apiKey?: string | null): Promise<ModelsView> {
      if (input.id !== null) await stopIfUsing(input.id)
      return deps.models.save(input, apiKey)
    },

    async deleteModel(id: string): Promise<ModelsView> {
      await stopIfUsing(id)
      return deps.models.delete(id)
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
        explained: failed.filter((test) => analyses[test.id]?.explanation).length,
        failed: failed.map((test) => {
          const analysis = analyses[test.id]
          return {
            testId: test.id,
            title: test.titlePath.join(' › '),
            explainedBy: analysis?.explanation ? (analysis.model ?? 'a model') : null,
            error: analysis?.error ?? null
          }
        }),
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

    async preview(runId: string, modelId: string, testId: string | null): Promise<LlmPreview> {
      return prepare(runId, await readyModel(modelId), testId)
    },

    async analyze(
      runId: string,
      modelId: string,
      digest: string,
      testId: string | null
    ): Promise<null> {
      if (active) throw new PlayRunError('LLM_BUSY', 'Explanations are already being written.')
      const controller = new AbortController()
      let release = () => {}
      active = { controller, done: new Promise<void>((resolve) => (release = resolve)), modelId }
      const finish = () => {
        active = null
        release()
      }

      try {
        // The model was previewed, so a missing one means it was deleted since.
        if (!(await deps.models.get(modelId))) throw stale()
        const model = await readyModel(modelId)
        const preview = await prepare(runId, model, testId)
        if (preview.digest !== digest) throw stale()
        const provider = deps.createProvider(model, await deps.models.getKey(modelId))

        let done = 0
        let total = preview.items.length
        const report = (state: LlmProgressEvent['state'], error: string | null) =>
          deps.emit({ runId, testId, done, total, state, error })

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
        }).then(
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

    async test(modelId: string): Promise<null> {
      const model = await deps.models.get(modelId)
      if (!model) throw new PlayRunError('LLM_NO_MODEL', 'Add a model in Settings.')
      const provider = deps.createProvider(model, await deps.models.getKey(modelId))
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
