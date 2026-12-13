import { reportStore, useModels, useReport, useRun } from '../../stores'
import { primaryButton, quietButton } from '../run-config/styles'
import { FailuresList } from './FailuresList'
import { ModelPicker } from './ModelPicker'
import { NoReport } from './NoReport'
import { PreviewDialog } from './PreviewDialog'
import { ReportFrame } from './ReportFrame'

export function ReportPanel() {
  const view = useReport((s) => s.view)
  const runId = useReport((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')
  const progress = useReport((s) => s.progress)
  const error = useReport((s) => s.error)
  const focus = useReport((s) => s.focusTest)
  const hasModel = useModels((s) => Boolean(s.view?.activeId))
  const { requestPreview, cancel, openNative } = reportStore.getState()

  const left = view ? view.failures - view.explained : 0
  let summary = ''
  if (progress) {
    const next = Math.min(progress.done + 1, progress.total)
    summary = `Explaining ${next} of ${progress.total}…`
  } else if (view && view.failures > 0) {
    summary = `${view.explained} of ${view.failures} failures explained`
  } else if (view) {
    summary = 'No failures to explain'
  }

  if (!runId || !finished) return <NoReport what="report" />

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-panel px-4 py-2">
        <ModelPicker disabled={progress !== null} />
        <button
          type="button"
          className={primaryButton}
          disabled={!view || !hasModel || left === 0 || progress !== null}
          onClick={() => void requestPreview(null)}
        >
          Explain all failures
        </button>
        {progress && progress.testId === null && (
          <button type="button" className={quietButton} onClick={() => void cancel()}>
            Stop explaining
          </button>
        )}
        <p className="ml-1 text-muted tabular-nums" role="status">
          {summary}
        </p>
        <span className="ml-auto" />
        <button type="button" className={quietButton} onClick={() => void openNative()}>
          Open Playwright report
        </button>
      </div>
      {error && (
        <p className="px-4 py-2 whitespace-pre-wrap text-fail" role="alert">
          {error}
        </p>
      )}
      {view ? (
        <div className="flex min-h-0 flex-1">
          {view.failed.length > 0 && <FailuresList failed={view.failed} canExplain={hasModel} />}
          <div className="flex min-w-0 flex-1 flex-col">
            <ReportFrame html={view.html} focus={focus} />
          </div>
        </div>
      ) : (
        !error && <p className="px-4 text-muted">Loading the report…</p>
      )}
      <PreviewDialog />
    </div>
  )
}
