import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLlmConfigStore, type Provider } from '../../src/core'
import { ProviderError } from '../../src/core/llm/provider-error'
import { createReportService } from '../../src/main/services/report-service'
import type { LlmProgressEvent } from '../../src/shared/ipc'
import { llmAnalyzeSchema, llmSetConfigSchema, reportRunSchema } from '../../src/shared/schemas'
import type { LlmSettings } from '../../src/shared/types'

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
  await writeFile(
    join(runsDir, runId, 'run.json'),
    JSON.stringify({ workspaceRoot: project, envFile: null })
  )
})
afterEach(async () => {
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

const local: LlmSettings = { enabled: true, provider: 'openai', model: 'llama', baseUrl: 'http://localhost:1/v1' }
const answer = {
  explanation: { summary: 'Pay now is missing.', likelyCause: 'c', suggestedFix: 'f', confidence: 'low' as const },
  model: 'llama'
}

function setup(explain: Provider['explain'] = async () => answer) {
  const config = createLlmConfigStore(join(base, 'llm.json'), {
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
    config,
    createProvider,
    openPath,
    emit: (event) => events.push(event),
    systemEnv: {},
    homeDir: base
  })
  const finished = () =>
    vi.waitFor(() => expect(['finished', 'cancelled']).toContain(events.at(-1)?.state))
  return { service, config, events, spy, createProvider, openPath, finished }
}
const code = (value: string) => ({ code: value })

describe('report service', () => {
  it('returns the report of a run', async () => {
    const view = await setup().service.get(runId)
    expect(view).toMatchObject({ failures: 2, explained: 0 })
    expect(view.html).toContain('Pay now')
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

  it('previews nothing and sends nothing while disabled', async () => {
    const { service, config, spy, createProvider } = setup()
    await config.set({ ...local, enabled: false })
    await expect(service.preview(runId)).rejects.toMatchObject(code('LLM_DISABLED'))
    await expect(service.analyze(runId, 'a'.repeat(64))).rejects.toMatchObject(code('LLM_DISABLED'))
    expect(createProvider).not.toHaveBeenCalled()
    expect(spy).not.toHaveBeenCalled()
  })

  it('asks for a key when Anthropic has none', async () => {
    const { service, config } = setup()
    await config.set({ enabled: true, provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: null })
    await expect(service.preview(runId)).rejects.toMatchObject(code('LLM_NOT_CONFIGURED'))
  })

  it('previews without sending', async () => {
    const { service, config, spy } = setup()
    await config.set(local)
    const preview = await service.preview(runId)
    expect(preview).toMatchObject({ destination: 'http://localhost:1', model: 'llama', omitted: 0 })
    expect(preview.items).toHaveLength(2)
    expect(spy).not.toHaveBeenCalled()
  })

  it('refuses a stale preview', async () => {
    const { service, config, spy } = setup()
    await config.set(local)
    const { digest } = await service.preview(runId)
    await writeFile(join(project, '.env'), 'LOCATOR=Pay now\n')
    await expect(service.analyze(runId, digest)).rejects.toMatchObject(code('LLM_PREVIEW_STALE'))
    expect(spy).not.toHaveBeenCalled()
    // A refused request must not leave the service busy.
    await expect(service.analyze(runId, digest)).rejects.toMatchObject(code('LLM_PREVIEW_STALE'))
  })

  it('reports progress and adds the explanation to the report', async () => {
    const { service, config, events, spy, finished } = setup()
    await config.set(local)
    const preview = await service.preview(runId)
    await service.analyze(runId, preview.digest)
    await finished()
    expect(spy.mock.calls.map((c) => c[1])).toEqual(preview.items.map((i) => i.text))
    expect(events.at(-1)).toEqual({ runId, done: 2, total: 2, state: 'finished', error: null })
    const view = await service.get(runId)
    expect(view.explained).toBe(2)
    expect(view.html).toContain('Pay now is missing.')
    expect((await service.preview(runId)).items).toEqual([])
  })

  it('allows one analysis at a time', async () => {
    const { service, config } = setup(() => new Promise(() => {}))
    await config.set(local)
    const { digest } = await service.preview(runId)
    const first = service.analyze(runId, digest)
    await expect(service.analyze(runId, digest)).rejects.toMatchObject(code('LLM_BUSY'))
    await first
  })

  it('keeps the report working after the provider fails', async () => {
    const { service, config, events, finished } = setup(async () => {
      throw new ProviderError('The server was unreachable.', true)
    })
    await config.set(local)
    await service.analyze(runId, (await service.preview(runId)).digest)
    await finished()
    expect(events.at(-1)).toMatchObject({ state: 'finished', error: 'The server was unreachable.' })
    const view = await service.get(runId)
    expect(view).toMatchObject({ failures: 2, explained: 0 })
    expect(view.html).toContain('The server was unreachable.')
    // The failed one can be asked again.
    expect((await service.preview(runId)).items).toHaveLength(2)
  })

  it.each([['cancel'], ['cancelAll']] as const)('aborts on %s', async (method) => {
    let aborted = false
    const { service, config, events, finished } = setup(
      (_system, _user, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => {
            aborted = true
            reject(signal.reason)
          })
        )
    )
    await config.set(local)
    await service.analyze(runId, (await service.preview(runId)).digest)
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
    await run.config.set(local, 'first-key')
    await run.service.analyze(runId, (await run.service.preview(runId)).digest)
    await vi.waitFor(() => expect(signals).toHaveLength(1))
    return { ...run, signals }
  }

  it.each<[string, LlmSettings, (string | null)?]>([
    ['explanations are turned off', { ...local, enabled: false }],
    ['the key is removed', local, null],
    ['the key is replaced', local, 'second-key'],
    ['the server changes', { ...local, baseUrl: 'http://localhost:2/v1' }],
    ['the model changes', { ...local, model: 'other' }]
  ])('stops sending when %s', async (_name, settings, apiKey) => {
    const { service, signals, events, spy } = await explaining()
    await service.setConfig(settings, apiKey)
    // Over by the time the save returns, so the app can say so.
    expect(events.at(-1)).toMatchObject({ state: 'cancelled' })
    expect(signals[0].aborted).toBe(true)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('carries on when saving changes nothing', async () => {
    const { service, signals } = await explaining()
    expect(await service.setConfig(local)).toMatchObject({ enabled: true, hasKey: true })
    expect(signals[0].aborted).toBe(false)
    await service.cancel()
  })

  it('turns a failed connection test into a clear error', async () => {
    const { service, config, createProvider } = setup()
    await config.set(local)
    createProvider.mockReturnValueOnce({
      explain: async () => answer,
      test: async () => {
        throw new ProviderError('Could not reach localhost:1.', true)
      }
    })
    await expect(service.test()).rejects.toMatchObject({
      code: 'LLM_FAILED',
      message: 'Could not reach localhost:1.'
    })
    await expect(service.test()).resolves.toBeNull()
  })
})

describe('report request schemas', () => {
  it('accepts only UUID run ids', () => {
    expect(reportRunSchema.safeParse({ runId }).success).toBe(true)
    expect(reportRunSchema.safeParse({ runId: '../x' }).success).toBe(false)
    expect(llmAnalyzeSchema.safeParse({ runId: '..', digest: 'a'.repeat(64) }).success).toBe(false)
    expect(llmAnalyzeSchema.safeParse({ runId, digest: 'nope' }).success).toBe(false)
  })

  it('accepts a key to set, remove or keep, but not one with spaces inside', () => {
    for (const apiKey of ['sk-abc', null, undefined]) {
      expect(llmSetConfigSchema.safeParse({ settings: local, apiKey }).success).toBe(true)
    }
    expect(llmSetConfigSchema.safeParse({ settings: local, apiKey: 'a\nb' }).success).toBe(false)
    expect(llmSetConfigSchema.safeParse({ settings: local, apiKey: '' }).success).toBe(false)
  })
})
