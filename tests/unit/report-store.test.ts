import { describe, expect, it, vi } from 'vitest'
import { createReportStore, followRuns } from '../../src/renderer/src/stores/report-store'
import { createRunStore } from '../../src/renderer/src/stores/run-store'
import { createWorkspaceStore } from '../../src/renderer/src/stores/workspace-store'
import { fail, fakeApi, llmConfig, llmPreview, ok, reportView } from './fake-api'

const settings = { enabled: true, provider: 'anthropic' as const, model: 'claude-opus-5-5', baseUrl: null }
const settle = () => new Promise((done) => setTimeout(done))

async function opened() {
  const fake = fakeApi()
  const store = createReportStore(fake.api)
  await store.getState().showReport('r1')
  return { ...fake, store }
}

describe('report store', () => {
  it('loads the report for a finished run', async () => {
    const { store, api } = await opened()
    expect(api.report.get).toHaveBeenCalledWith('r1')
    expect(store.getState()).toMatchObject({ tab: 'report', runId: 'r1', view: { failures: 1 } })
  })

  it('opens the results summary from the same data as the report', async () => {
    const { api } = fakeApi()
    const store = createReportStore(api)
    await store.getState().showSummary('r1')
    expect(api.report.get).toHaveBeenCalledWith('r1')
    expect(store.getState()).toMatchObject({ tab: 'summary', runId: 'r1', view: { failures: 1 } })
  })

  it('moves between the three tabs without losing the loaded run', async () => {
    const { store, api } = await opened()
    store.getState().showOutput()
    expect(store.getState()).toMatchObject({ tab: 'output', runId: 'r1' })
    await store.getState().showSummary('r1')
    await store.getState().showReport('r1')
    expect(store.getState().tab).toBe('report')
    expect(api.report.get).toHaveBeenCalledTimes(3)
  })

  it('can show a tab before any run has finished', () => {
    const { api } = fakeApi()
    const store = createReportStore(api)
    store.getState().showTab('summary')
    expect(store.getState()).toMatchObject({ tab: 'summary', runId: null, view: null })
    expect(api.report.get).not.toHaveBeenCalled()
  })

  it('shows why there is no report', async () => {
    const { api } = fakeApi()
    api.report.get.mockResolvedValueOnce(fail('This run has no results.'))
    const store = createReportStore(api)
    await store.getState().showReport('r1')
    expect(store.getState()).toMatchObject({ view: null, error: 'This run has no results.' })
  })

  it('forgets the report when a new run starts or the project changes', async () => {
    const { api } = fakeApi()
    const report = createReportStore(api)
    const run = createRunStore(api)
    const workspace = createWorkspaceStore(api)
    followRuns(report, run, workspace)

    await report.getState().showReport('r1')
    await run.getState().start('a', workspace.getState().settings)
    expect(report.getState()).toMatchObject({ tab: 'output', runId: null, view: null })

    await report.getState().showReport('r1')
    await workspace.getState().openRecent('b')
    expect(report.getState()).toMatchObject({ tab: 'output', runId: null, view: null })
  })

  it('stops an analysis that no report is waiting for', async () => {
    const { store, api } = await opened()
    await store.getState().requestPreview()
    await store.getState().confirmSend()
    store.getState().reset()
    expect(api.llm.cancel).toHaveBeenCalled()
  })

  it('ignores a report reply and progress events for another run', async () => {
    const { api, progress } = fakeApi()
    let release: () => void = () => {}
    api.report.get.mockImplementationOnce(
      () => new Promise((done) => (release = () => done(ok(reportView({ html: 'old', failures: 0 })))))
    )
    const store = createReportStore(api)
    const first = store.getState().showReport('r0')
    await store.getState().showReport('r1')
    release()
    await first
    expect(store.getState().view?.html).toBe('<p>report</p>')

    progress({ runId: 'r0' })
    expect(store.getState().progress).toBeNull()
  })

  it('sends only after confirm, with the previewed digest', async () => {
    const { store, api } = await opened()
    await store.getState().requestPreview()
    expect(store.getState().preview?.digest).toBe('d1')
    expect(api.llm.analyze).not.toHaveBeenCalled()
    await store.getState().confirmSend()
    expect(api.llm.analyze).toHaveBeenCalledExactlyOnceWith('r1', 'd1')
    expect(store.getState()).toMatchObject({ preview: null, progress: { state: 'working', total: 1 } })
  })

  it('sends nothing when the preview is dismissed', async () => {
    const { store, api } = await opened()
    await store.getState().requestPreview()
    store.getState().dismissPreview()
    await store.getState().confirmSend()
    expect(api.llm.analyze).not.toHaveBeenCalled()
  })

  it('says so when there is nothing left to explain', async () => {
    const { store, api } = await opened()
    api.llm.preview.mockResolvedValueOnce(ok(llmPreview({ items: [] })))
    await store.getState().requestPreview()
    expect(store.getState()).toMatchObject({ preview: null, error: expect.stringContaining('already') })
  })

  it('opens the settings when explanations are not set up', async () => {
    const { store, api } = await opened()
    api.llm.preview.mockResolvedValueOnce({
      ok: false,
      error: { code: 'LLM_DISABLED', message: 'Turn on explanations first.' }
    })
    await store.getState().requestPreview()
    expect(store.getState()).toMatchObject({ settingsOpen: true, error: 'Turn on explanations first.' })
  })

  it('reloads the report as progress arrives', async () => {
    const { store, api, progress } = await opened()
    await store.getState().requestPreview()
    await store.getState().confirmSend()
    api.report.get.mockResolvedValue(ok(reportView({ html: 'explained', explained: 1 })))
    progress({ done: 1, state: 'finished', error: 'One failed.' })
    await settle()
    expect(store.getState()).toMatchObject({
      view: { html: 'explained' },
      progress: null,
      error: 'One failed.'
    })
  })

  it('shows the error and drops the preview when it is stale', async () => {
    const { store, api } = await opened()
    api.llm.analyze.mockResolvedValueOnce(fail('Preview it again.'))
    await store.getState().requestPreview()
    await store.getState().confirmSend()
    expect(store.getState()).toMatchObject({ preview: null, progress: null, error: 'Preview it again.' })
  })

  it('never keeps the typed key in state', async () => {
    const { store, api } = await opened()
    expect(await store.getState().saveConfig(settings, 'sk-typed-key')).toBe(true)
    expect(api.llm.setConfig).toHaveBeenCalledWith(settings, 'sk-typed-key')
    expect(JSON.stringify(store.getState())).not.toContain('sk-typed-key')
  })

  it('says that saving stopped the explanations', async () => {
    const { store, api, progress } = await opened()
    await store.getState().requestPreview()
    await store.getState().confirmSend()
    api.llm.setConfig.mockImplementationOnce(async (next) => {
      progress({ state: 'cancelled' })
      return ok(llmConfig(next))
    })
    await store.getState().saveConfig({ ...settings, enabled: false })
    expect(store.getState().notice).toBe('Saved. Explaining was stopped.')
    await store.getState().saveConfig(settings)
    expect(store.getState().notice).toBe('Saved.')
  })

  it('explains invalid settings without sending them', async () => {
    const { store, api } = await opened()
    const bad = { enabled: true, provider: 'openai' as const, model: 'm', baseUrl: 'http://elsewhere.test' }
    expect(await store.getState().saveConfig(bad)).toBe(false)
    expect(store.getState().error).toContain('https')
    expect(await store.getState().saveConfig({ ...settings, model: ' ' })).toBe(false)
    expect(store.getState().error).toContain('model')
    expect(api.llm.setConfig).not.toHaveBeenCalled()
  })

  it('reports the outcome of a connection test', async () => {
    const { store, api } = await opened()
    await store.getState().testConnection()
    expect(store.getState().notice).toBe('The connection works.')
    api.llm.test.mockImplementationOnce(vi.fn(async () => fail('Could not reach it.')))
    await store.getState().testConnection()
    expect(store.getState()).toMatchObject({ notice: null, error: 'Could not reach it.' })
  })
})
