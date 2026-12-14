import { describe, expect, it, vi } from 'vitest'
import { createReportStore, followRuns } from '../../src/renderer/src/stores/report-store'
import { createRunStore } from '../../src/renderer/src/stores/run-store'
import { createWorkspaceStore } from '../../src/renderer/src/stores/workspace-store'
import type { PlayRunApi } from '../../src/shared/ipc'
import type { SummaryRow } from '../../src/shared/report'
import { fail, fakeApi, llmPreview, MODEL_ID, ok, OTHER_MODEL_ID, reportView } from './fake-api'

const settle = () => new Promise((done) => setTimeout(done))

const row = (id: string): SummaryRow => ({
  id,
  title: id,
  file: 'a.spec.ts',
  line: 1,
  project: '',
  outcome: 'passed',
  durationMs: 1,
  retries: 0,
  error: null,
  attempts: []
})

function make(api: PlayRunApi, model: { id: string | null } = { id: MODEL_ID }) {
  const openSettings = vi.fn()
  const store = createReportStore(api, { activeModelId: () => model.id, openSettings })
  return { store, openSettings, model }
}

async function opened(modelId: string | null = MODEL_ID) {
  const fake = fakeApi()
  const made = make(fake.api, { id: modelId })
  await made.store.getState().showReport('r1')
  return { ...fake, ...made }
}

describe('report store', () => {
  it('loads the report for a finished run', async () => {
    const { store, api } = await opened()
    expect(api.report.get).toHaveBeenCalledWith('r1')
    expect(store.getState()).toMatchObject({ tab: 'report', runId: 'r1', view: { failures: 1 } })
  })

  it('loads a finished run into the Run view, with the first failure selected', async () => {
    const { api } = fakeApi()
    api.report.get.mockResolvedValueOnce(
      ok(
        reportView({
          summary: {
            ...reportView().summary,
            rows: [
              { ...row('pass'), outcome: 'passed' },
              { ...row('broke'), outcome: 'failed' }
            ]
          }
        })
      )
    )
    const { store } = make(api)
    await store.getState().loadRun('r1')
    expect(store.getState()).toMatchObject({ tab: 'run', runId: 'r1', selected: 'broke' })
  })

  it('moves between Run and Report without losing the loaded run', async () => {
    const { store, api } = await opened()
    store.getState().showRun()
    expect(store.getState()).toMatchObject({ tab: 'run', runId: 'r1' })
    await store.getState().showReport('r1')
    expect(store.getState().tab).toBe('report')
    expect(api.report.get).toHaveBeenCalledTimes(2)
  })

  it('opens the Summary tab on the same run, and loads that run if it is a new one', async () => {
    const { store, api } = await opened()
    await store.getState().showSummary('r1')
    expect(store.getState()).toMatchObject({ tab: 'summary', runId: 'r1' })
    await store.getState().showSummary('r2')
    expect(store.getState()).toMatchObject({ tab: 'summary', runId: 'r2' })
    expect(api.report.get).toHaveBeenLastCalledWith('r2')
  })

  it('selects a test, and opens or closes the terminal drawer', async () => {
    const { store } = await opened()
    store.getState().select('t9')
    expect(store.getState().selected).toBe('t9')
    expect(store.getState().terminalOpen).toBe(false)
    store.getState().toggleTerminal()
    expect(store.getState().terminalOpen).toBe(true)
  })

  it('shows a test in the report by switching to it', async () => {
    const { store } = await opened()
    store.getState().showRun()
    store.getState().showTest('t1')
    expect(store.getState()).toMatchObject({ tab: 'report', focusTest: { testId: 't1' } })
  })

  it('loads the results by itself when a run finishes', async () => {
    const { api, emit } = fakeApi()
    const { store: report } = make(api)
    const run = createRunStore(api)
    const workspace = createWorkspaceStore(api)
    followRuns(report, run, workspace)
    await run.getState().start('a', workspace.getState().settings)
    emit('r1', 'failed')
    await settle()
    expect(api.report.get).toHaveBeenCalledWith('r1')
    expect(report.getState()).toMatchObject({ tab: 'run', runId: 'r1' })
  })

  it('shows why there is no report', async () => {
    const { api } = fakeApi()
    api.report.get.mockResolvedValueOnce(fail('This run has no results.'))
    const { store } = make(api)
    await store.getState().showReport('r1')
    expect(store.getState()).toMatchObject({ view: null, error: 'This run has no results.' })
  })

  it('forgets the report when a new run starts or the project changes', async () => {
    const { api } = fakeApi()
    const { store: report } = make(api)
    const run = createRunStore(api)
    const workspace = createWorkspaceStore(api)
    followRuns(report, run, workspace)

    await report.getState().showReport('r1')
    await run.getState().start('a', workspace.getState().settings)
    expect(report.getState()).toMatchObject({ tab: 'run', runId: null, view: null })

    await report.getState().showReport('r1')
    await workspace.getState().openRecent('b')
    expect(report.getState()).toMatchObject({ tab: 'run', runId: null, view: null })
  })

  it('stops an analysis that no report is waiting for', async () => {
    const { store, api } = await opened()
    await store.getState().requestPreview(null)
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
    const { store } = make(api)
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
    await store.getState().requestPreview(null)
    expect(store.getState().preview?.digest).toBe('d1')
    expect(api.llm.analyze).not.toHaveBeenCalled()
    await store.getState().confirmSend()
    expect(api.llm.analyze).toHaveBeenCalledExactlyOnceWith('r1', MODEL_ID, 'd1', null)
    expect(store.getState()).toMatchObject({ preview: null, progress: { state: 'working', total: 1 } })
  })

  it('sends nothing when the preview is dismissed', async () => {
    const { store, api } = await opened()
    await store.getState().requestPreview(null)
    store.getState().dismissPreview()
    await store.getState().confirmSend()
    expect(api.llm.analyze).not.toHaveBeenCalled()
  })

  it('says so when there is nothing left to explain', async () => {
    const { store, api } = await opened()
    api.llm.preview.mockResolvedValueOnce(ok(llmPreview({ items: [] })))
    await store.getState().requestPreview(null)
    expect(store.getState()).toMatchObject({ preview: null, error: expect.stringContaining('already') })
  })

  it('requestPreview(id) asks for that test with the active model', async () => {
    const { store, api } = await opened()
    await store.getState().requestPreview('t1')
    expect(api.llm.preview).toHaveBeenCalledWith('r1', MODEL_ID, 't1')
  })

  it('with no active model, requestPreview opens Settings and sends nothing', async () => {
    const { store, api, openSettings } = await opened(null)
    await store.getState().requestPreview('t1')
    expect(openSettings).toHaveBeenCalled()
    expect(api.llm.preview).not.toHaveBeenCalled()
    expect(store.getState().error).toBe('Add a model in Settings.')
  })

  it.each(['LLM_NOT_CONFIGURED', 'LLM_NO_MODEL'] as const)('%s opens Settings', async (code) => {
    const { store, api, openSettings } = await opened()
    api.llm.preview.mockResolvedValueOnce({ ok: false, error: { code, message: 'Add a key.' } })
    await store.getState().requestPreview(null)
    expect(openSettings).toHaveBeenCalled()
    expect(store.getState()).toMatchObject({ preview: null, error: 'Add a key.' })
  })

  it('confirmSend passes the previewed model id and test id, not the current selection', async () => {
    const { store, api, model } = await opened()
    api.llm.preview.mockResolvedValueOnce(ok(llmPreview({ testId: 't1' })))
    await store.getState().requestPreview('t1')
    model.id = OTHER_MODEL_ID
    await store.getState().confirmSend()
    expect(api.llm.analyze).toHaveBeenCalledExactlyOnceWith('r1', MODEL_ID, 'd1', 't1')
    expect(store.getState().progress).toMatchObject({ testId: 't1', state: 'working' })
  })

  it('knows which failures are being sent, and forgets them when the job ends', async () => {
    const { store, api, progress } = await opened()
    const items = ['t1', 't2'].map((testId) => ({ testId, title: testId, text: testId }))
    api.llm.preview.mockResolvedValueOnce(ok(llmPreview({ items, omitted: 3 })))
    await store.getState().requestPreview(null)
    expect(store.getState().sending).toEqual([])
    await store.getState().confirmSend()
    expect(store.getState().sending).toEqual(['t1', 't2'])
    progress({ runId: 'r1', state: 'finished' })
    expect(store.getState().sending).toEqual([])
  })

  it('remembers which test to show in the report', async () => {
    const { store } = await opened()
    store.getState().showTest('t1')
    expect(store.getState().focusTest).toEqual({ testId: 't1', seq: 1 })
    store.getState().showTest('t1')
    expect(store.getState().focusTest).toEqual({ testId: 't1', seq: 2 })
  })
  it('reloads the report as progress arrives', async () => {
    const { store, api, progress } = await opened()
    await store.getState().requestPreview(null)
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
    await store.getState().requestPreview(null)
    await store.getState().confirmSend()
    expect(store.getState()).toMatchObject({ preview: null, progress: null, error: 'Preview it again.' })
  })
})
