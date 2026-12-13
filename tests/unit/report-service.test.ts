import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createModelsStore, type Provider } from '../../src/core'
import { ProviderError } from '../../src/core/llm/provider-error'
import { createReportService } from '../../src/main/services/report-service'
import type { LlmProgressEvent } from '../../src/shared/ipc'
import { llmAnalyzeSchema, modelSaveSchema, reportRunSchema } from '../../src/shared/schemas'
import type { ModelInput } from '../../src/shared/types'

let base: string
let runsDir: string
let project: string
const runId = randomUUID()

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'playrun-service-'))
  runsDir = join(base, 'runs')
  project = join(base, 'project')
  await mkdir(join(runsDir, runId, 'html'), { recursive: true })
  await mkdir(project)
  await copyFile('tests/unit/results.sample.json', join(runsDir, runId, 'results.json'))
  await writeFile(join(runsDir, runId, 'run.json'), JSON.stringify({ workspaceRoot: project }))
})
afterEach(async () => {
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

const local: ModelInput = {
  id: null,
  name: 'Local llama',
  preset: 'custom',
  provider: 'openai',
  model: 'llama',
  baseUrl: 'http://localhost:1/v1'
}
const answer = {
  explanation: { summary: 'Pay now is missing.', likelyCause: 'c', suggestedFix: 'f', confidence: 'low' as const },
  model: 'llama'
}

function setup(explain: Provider['explain'] = async () => answer) {
  const models = createModelsStore(join(base, 'models.json'), {
    available: () => true,
    encrypt: (v) => v,
    decrypt: (v) => v
  })
  const events: LlmProgressEvent[] = []
  const spy = vi.fn(explain)
  const createProvider = vi.fn((): Provider => ({ explain: spy, test: async () => {} }))
  const openPath = vi.fn(async () => '')
  const service = createReportService({
    runsDir,
    models,
    createProvider,
    openPath,
    emit: (event) => events.push(event),
    systemEnv: {},
    homeDir: base
  })
  const finished = () =>
    vi.waitFor(() => expect(['finished', 'cancelled']).toContain(events.at(-1)?.state))
  /** Saves a model and returns its id. */
  const add = async (input: ModelInput = local, key?: string) => {
    const view = await service.saveModel(input, key)
    return view.models.find((m) => m.name === input.name)!.id
  }
  return { service, models, events, spy, createProvider, openPath, finished, add }
}
const code = (value: string) => ({ code: value })

/** Writes a results file with `count` failed tests, ids f0..f(count-1). */
async function manyFailures(count: number) {
  const sample = JSON.parse(await readFile('tests/unit/results.sample.json', 'utf8'))
  const suite = sample.suites[0]
  const failing = (suite.suites?.[0]?.specs ?? suite.specs).find(
    (s: { title: string }) => s.title === 'pays'
  )
  const specs = Array.from({ length: count }, (_, i) => ({
    ...failing,
    id: `f${i}`,
    title: `failure ${i}`
  }))
  const target = suite.suites?.[0] ?? suite
  target.specs = specs
  await writeFile(join(runsDir, runId, 'results.json'), JSON.stringify(sample))
  return specs.map((s) => `${s.id}:${failing.tests[0].projectName}`)
}

describe('report service', () => {
  it('returns the report of a run, with every failure listed', async () => {
    const view = await setup().service.get(runId)
    expect(view).toMatchObject({ failures: 2, explained: 0 })
    expect(view.html).toContain('Pay now')
    expect(view.failed).toHaveLength(2)
    expect(view.failed[0]).toMatchObject({ explainedBy: null, error: null })
    expect(view.failed[0].title).toContain('›')
  })

  it('says when a run has no report', async () => {
    await expect(setup().service.get(randomUUID())).rejects.toMatchObject(code('REPORT_UNAVAILABLE'))
  })

  it('opens the Playwright report of the run', async () => {
    const { service, openPath } = setup()
    await expect(service.openNative(runId)).rejects.toMatchObject(code('REPORT_UNAVAILABLE'))
    await writeFile(join(runsDir, runId, 'html', 'index.html'), '<html></html>')
    await service.openNative(runId)
    expect(openPath).toHaveBeenCalledWith(join(runsDir, runId, 'html', 'index.html'))
  })

  it('previews nothing and sends nothing for a model that does not exist', async () => {
    const { service, spy, createProvider } = setup()
    const missing = randomUUID()
    await expect(service.preview(runId, missing, null)).rejects.toMatchObject(code('LLM_NO_MODEL'))
    // A send always follows a preview, so a missing model was deleted since.
    await expect(service.analyze(runId, missing, 'a'.repeat(64), null)).rejects.toMatchObject(
      code('LLM_PREVIEW_STALE')
    )
    expect(createProvider).not.toHaveBeenCalled()
    expect(spy).not.toHaveBeenCalled()
  })

  it('requires a key only for presets that need one', async () => {
    const { service, add } = setup()
    const ollama = await add({ ...local, name: 'Ollama', preset: 'ollama', baseUrl: 'http://localhost:11434/v1' })
    await expect(service.preview(runId, ollama, null)).resolves.toBeTruthy()
    const deepseek = await add({ ...local, name: 'DeepSeek', preset: 'deepseek', baseUrl: 'https://api.deepseek.com/v1' })
    await expect(service.preview(runId, deepseek, null)).rejects.toMatchObject({
      code: 'LLM_NOT_CONFIGURED',
      message: 'Add an API key for DeepSeek in Settings.'
    })
    const anthropic = await add({ ...local, name: 'Claude', preset: 'anthropic', provider: 'anthropic', baseUrl: null })
    await expect(service.preview(runId, anthropic, null)).rejects.toMatchObject(code('LLM_NOT_CONFIGURED'))
  })

  it('previews without sending', async () => {
    const { service, spy, add } = setup()
    const id = await add()
    const preview = await service.preview(runId, id, null)
    expect(preview).toMatchObject({
      destination: 'http://localhost:1',
      model: 'llama',
      modelId: id,
      modelName: 'Local llama',
      testId: null,
      omitted: 0
    })
    expect(preview.items).toHaveLength(2)
    expect(spy).not.toHaveBeenCalled()
  })

  it('previews one failure by test id, even when it is explained', async () => {
    const { service, add, finished } = setup()
    const id = await add()
    const all = await service.preview(runId, id, null)
    await service.analyze(runId, id, all.digest, null)
    await finished()
    const target = all.items[1].testId
    const one = await service.preview(runId, id, target)
    expect(one.items.map((i) => i.testId)).toEqual([target])
    expect(one.testId).toBe(target)
  })

  it('refuses a test id that is not a failure of the run', async () => {
    const { service, add } = setup()
    const id = await add()
    await expect(service.preview(runId, id, 'nope')).rejects.toMatchObject(code('TEST_NOT_FOUND'))
  })

  it('explains a failure past the limit on its own', async () => {
    const ids = await manyFailures(12)
    const { service, add } = setup()
    const id = await add()
    const all = await service.preview(runId, id, null)
    expect(all.items).toHaveLength(10)
    expect(all.omitted).toBe(2)
    const last = await service.preview(runId, id, ids[11])
    expect(last.items.map((i) => i.testId)).toEqual([ids[11]])
    expect((await service.get(runId)).failed).toHaveLength(12)
  })

  it('refuses a stale preview', async () => {
    const { service, spy, add } = setup()
    const id = await add()
    const { digest } = await service.preview(runId, id, null)
    await writeFile(join(project, '.env'), 'LOCATOR=Pay now\n')
    await expect(service.analyze(runId, id, digest, null)).rejects.toMatchObject(code('LLM_PREVIEW_STALE'))
    expect(spy).not.toHaveBeenCalled()
    // A refused request must not leave the service busy.
    await expect(service.analyze(runId, id, digest, null)).rejects.toMatchObject(code('LLM_PREVIEW_STALE'))
  })

  it('rejects a send after the previewed model changed', async () => {
    const { service, spy, add } = setup()
    const id = await add()
    const { digest } = await service.preview(runId, id, null)
    await service.saveModel({ ...local, id, baseUrl: 'http://localhost:2/v1' })
    await expect(service.analyze(runId, id, digest, null)).rejects.toMatchObject(code('LLM_PREVIEW_STALE'))
    await service.deleteModel(id)
    await expect(service.analyze(runId, id, digest, null)).rejects.toMatchObject({
      code: 'LLM_PREVIEW_STALE',
      message: expect.stringContaining('Preview it again')
    })
    expect(spy).not.toHaveBeenCalled()
  })

  it('the digest differs between two models with the same server and model name', async () => {
    const { service, add } = setup()
    const a = await add()
    const b = await add({ ...local, name: 'Twin' })
    const first = await service.preview(runId, a, null)
    const second = await service.preview(runId, b, null)
    expect(first.digest).not.toBe(second.digest)
    await expect(service.analyze(runId, b, first.digest, null)).rejects.toMatchObject(
      code('LLM_PREVIEW_STALE')
    )
  })

  it('reports progress and adds the explanation to the report', async () => {
    const { service, events, spy, finished, add } = setup()
    const id = await add()
    const preview = await service.preview(runId, id, null)
    await service.analyze(runId, id, preview.digest, null)
    await finished()
    expect(spy.mock.calls.map((c) => c[1])).toEqual(preview.items.map((i) => i.text))
    expect(events.at(-1)).toEqual({ runId, testId: null, done: 2, total: 2, state: 'finished', error: null })
    const view = await service.get(runId)
    expect(view.explained).toBe(2)
    expect(view.failed.every((f) => f.explainedBy === 'llama')).toBe(true)
    expect(view.html).toContain('Pay now is missing.')
    expect((await service.preview(runId, id, null)).items).toEqual([])
  })

  it('progress events carry the test id', async () => {
    const { service, events, finished, add } = setup()
    const id = await add()
    const preview = await service.preview(runId, id, null)
    const target = preview.items[0].testId
    const one = await service.preview(runId, id, target)
    await service.analyze(runId, id, one.digest, target)
    await finished()
    expect(events.length).toBeGreaterThan(0)
    expect(events.every((e) => e.testId === target)).toBe(true)
  })

  it('allows one analysis at a time', async () => {
    const { service, add } = setup(() => new Promise(() => {}))
    const id = await add()
    const { digest } = await service.preview(runId, id, null)
    const first = service.analyze(runId, id, digest, null)
    await expect(service.analyze(runId, id, digest, null)).rejects.toMatchObject(code('LLM_BUSY'))
    await first
  })

  it('keeps the report working after the provider fails', async () => {
    const { service, events, finished, add } = setup(async () => {
      throw new ProviderError('The server was unreachable.', true)
    })
    const id = await add()
    await service.analyze(runId, id, (await service.preview(runId, id, null)).digest, null)
    await finished()
    expect(events.at(-1)).toMatchObject({ state: 'finished', error: 'The server was unreachable.' })
    const view = await service.get(runId)
    expect(view).toMatchObject({ failures: 2, explained: 0 })
    expect(view.failed[0].error).toBe('The server was unreachable.')
    expect(view.html).toContain('The server was unreachable.')
    // The failed one can be asked again.
    expect((await service.preview(runId, id, null)).items).toHaveLength(2)
  })

  it.each([['cancel'], ['cancelAll']] as const)('aborts on %s', async (method) => {
    let aborted = false
    const { service, events, finished, add } = setup(
      (_system, _user, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => {
            aborted = true
            reject(signal.reason)
          })
        )
    )
    const id = await add()
    await service.analyze(runId, id, (await service.preview(runId, id, null)).digest, null)
    await vi.waitFor(() => expect(events.length).toBeGreaterThan(0))
    await new Promise((done) => setTimeout(done, 20))
    await service[method]()
    await finished()
    expect(aborted).toBe(true)
    expect(events.at(-1)).toMatchObject({ state: 'cancelled', error: null })
  })

  /** A batch that is waiting for the model's first answer. */
  async function explaining() {
    const signals: AbortSignal[] = []
    const run = setup(
      (_system, _user, signal) =>
        new Promise((_resolve, reject) => {
          signals.push(signal)
          signal.addEventListener('abort', () => reject(signal.reason))
        })
    )
    const id = await run.add(local, 'first-key')
    const other = await run.add({ ...local, name: 'Other' })
    await run.service.analyze(runId, id, (await run.service.preview(runId, id, null)).digest, null)
    await vi.waitFor(() => expect(signals).toHaveLength(1))
    return { ...run, signals, id, other }
  }

  it.each<[string, (s: Awaited<ReturnType<typeof explaining>>) => Promise<unknown>]>([
    ['its model is deleted', (s) => s.service.deleteModel(s.id)],
    ['its key is removed', (s) => s.service.saveModel({ ...local, id: s.id }, null)],
    ['its key is replaced', (s) => s.service.saveModel({ ...local, id: s.id }, 'second-key')],
    ['its server changes', (s) => s.service.saveModel({ ...local, id: s.id, baseUrl: 'http://localhost:2/v1' })],
    ['its model name changes', (s) => s.service.saveModel({ ...local, id: s.id, model: 'other' })]
  ])('stops sending when %s', async (_name, act) => {
    const state = await explaining()
    await act(state)
    // Over by the time the save returns, so the app can say so.
    expect(state.events.at(-1)).toMatchObject({ state: 'cancelled' })
    expect(state.signals[0].aborted).toBe(true)
    expect(state.spy).toHaveBeenCalledTimes(1)
  })

  it('carries on when another model is changed', async () => {
    const { service, signals, other } = await explaining()
    await service.saveModel({ ...local, id: other, name: 'Other', model: 'x' })
    await service.deleteModel(other)
    expect(signals[0].aborted).toBe(false)
    await service.cancel()
  })

  it('turns a failed connection test into a clear error', async () => {
    const { service, createProvider, add } = setup()
    const id = await add()
    createProvider.mockReturnValueOnce({
      explain: async () => answer,
      test: async () => {
        throw new ProviderError('Could not reach localhost:1.', true)
      }
    })
    await expect(service.test(id)).rejects.toMatchObject({
      code: 'LLM_FAILED',
      message: 'Could not reach localhost:1.'
    })
    await expect(service.test(id)).resolves.toBeNull()
    await expect(service.test(randomUUID())).rejects.toMatchObject(code('LLM_NO_MODEL'))
  })
})

describe('report request schemas', () => {
  it('accepts only UUID run and model ids', () => {
    const modelId = randomUUID()
    const digest = 'a'.repeat(64)
    expect(reportRunSchema.safeParse({ runId }).success).toBe(true)
    expect(reportRunSchema.safeParse({ runId: '../x' }).success).toBe(false)
    expect(llmAnalyzeSchema.safeParse({ runId, modelId, digest, testId: null }).success).toBe(true)
    expect(llmAnalyzeSchema.safeParse({ runId: '..', modelId, digest, testId: null }).success).toBe(false)
    expect(llmAnalyzeSchema.safeParse({ runId, modelId: 'x', digest, testId: null }).success).toBe(false)
    expect(llmAnalyzeSchema.safeParse({ runId, modelId, digest: 'nope', testId: null }).success).toBe(false)
  })

  it('accepts a key to set, remove or keep, but not one with spaces inside', () => {
    for (const apiKey of ['sk-abc', null, undefined]) {
      expect(modelSaveSchema.safeParse({ model: local, apiKey }).success).toBe(true)
    }
    expect(modelSaveSchema.safeParse({ model: local, apiKey: 'a\nb' }).success).toBe(false)
    expect(modelSaveSchema.safeParse({ model: local, apiKey: '' }).success).toBe(false)
  })
})
