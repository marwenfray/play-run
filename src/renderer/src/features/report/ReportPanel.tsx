import { reportStore, useReport, useRun } from '../../stores'
import { primaryButton, quietButton } from '../run-config/styles'
import { LlmSettingsForm } from './LlmSettingsForm'
import { NoReport } from './NoReport'
import { PreviewDialog } from './PreviewDialog'
import { ReportFrame } from './ReportFrame'

export function ReportPanel() {
  const view = useReport((s) => s.view)
  const runId = useReport((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')
  const progress = useReport((s) => s.progress)
  const error = useReport((s) => s.error)
  const settingsOpen = useReport((s) => s.settingsOpen)
  const { requestPreview, cancel, openNative, toggleSettings } = reportStore.getState()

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
      <div className="flex flex-wrap items-center gap-2 border-b border-rule px-4 py-2">
        <button
          type="button"
          className={primaryButton}
          disabled={!view || left === 0 || progress !== null}
          onClick={() => void requestPreview()}
        >
          Explain failures
        </button>
        {progress && (
          <button type="button" className={quietButton} onClick={() => void cancel()}>
            Stop explaining
          </button>
        )}
        <p className="text-muted" role="status">
          {summary}
        </p>
        <span className="ml-auto" />
        <button type="button" className={quietButton} onClick={() => void openNative()}>
          Open Playwright report
        </button>
        <button
          type="button"
          className={quietButton}
          aria-expanded={settingsOpen}
          onClick={() => void toggleSettings()}
        >
          Explanation settings
        </button>
      </div>
      {error && (
        <p className="px-4 pb-2 whitespace-pre-wrap text-fail" role="alert">
          {error}
        </p>
      )}
      {settingsOpen && <LlmSettingsForm />}
      {view ? (
        <ReportFrame html={view.html} />
      ) : (
        !error && <p className="px-4 text-muted">Loading the report…</p>
      )}
      <PreviewDialog />
    </div>
  )
}
