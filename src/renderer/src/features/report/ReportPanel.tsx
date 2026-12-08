import { reportStore, useReport } from '../../stores'
import { quietButton } from '../run-config/styles'
import { LlmSettingsForm } from './LlmSettingsForm'
import { PreviewDialog } from './PreviewDialog'

export function ReportPanel() {
  const view = useReport((s) => s.view)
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2">
        <button
          type="button"
          className="rounded bg-cue px-3 py-1 font-semibold text-bench"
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
        // No permissions: the report cannot run scripts, navigate or reach the app.
        <iframe
          className="min-h-0 w-full flex-1 border-0 border-t border-rule"
          sandbox=""
          srcDoc={view.html}
          title="Test report"
        />
      ) : (
        !error && <p className="px-4 text-muted">Loading the report…</p>
      )}
      <PreviewDialog />
    </div>
  )
}
