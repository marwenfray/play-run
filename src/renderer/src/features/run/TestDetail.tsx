import type { FailureEntry, SummaryRow } from '../../../../shared/report'
import { reportStore, runStore, useModels, useReport, useRun, workspaceStore } from '../../stores'
import { isActive } from '../../stores/run-store'
import { quietButton } from '../run-config/styles'
import { MARKS } from './Timeline'
import { formatDuration } from './timeline-layout'

const tone = { passed: 'text-pass', failed: 'text-fail', flaky: 'text-warn', skipped: 'text-muted' }

/** Everything about the selected test: where it ran, what broke, and what to do next. */
export function TestDetail({ row, failure }: { row: SummaryRow; failure: FailureEntry | undefined }) {
  const hasModel = useModels((s) => Boolean(s.view?.activeId))
  const explaining = useReport((s) => s.progress !== null)
  const busy = useRun(isActive)
  const { requestPreview, showTest } = reportStore.getState()

  const workers = [...new Set(row.attempts.map((a) => a.lane + 1))].join(', ')
  const meta = [
    row.project,
    workers && `worker ${workers}`,
    formatDuration(row.durationMs),
    row.retries > 0 ? `${row.retries} ${row.retries === 1 ? 'retry' : 'retries'}` : ''
  ].filter(Boolean)

  const runThis = () => {
    const { workspace, settings } = workspaceStore.getState()
    if (workspace) void runStore.getState().start(workspace.id, settings, [{ file: row.file, line: row.line }])
  }

  return (
    <section aria-label="Test details" className="border-t border-rule px-5 py-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="min-w-0 font-mono text-[13px] font-semibold break-words">
          <span className={tone[row.outcome]} aria-hidden="true">
            {MARKS[row.outcome]}{' '}
          </span>
          {row.title}
        </h2>
        <span className="text-xs text-muted">
          {row.outcome}
          {meta.length > 0 && ` · ${meta.join(' · ')}`}
        </span>
      </div>

      {row.attempts.length > 1 && (
        <p className="mt-1 text-xs text-muted">
          {row.attempts
            .map((a, i) => `Attempt ${i + 1}: ${a.outcome === 'flaky' ? 'passed' : a.outcome} in ${formatDuration(a.durationMs)}`)
            .join(' · ')}
        </p>
      )}

      {row.error && (
        <pre className="mt-3 max-h-72 overflow-auto rounded bg-code p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-code-ink">
          {row.error.message}
          {row.error.snippet && `\n\n${row.error.snippet}`}
          {row.error.stack && <span className="text-[#9a9ca0]">{`\n\n${row.error.stack}`}</span>}
        </pre>
      )}

      {failure?.explainedBy && (
        <p className="mt-2 text-xs text-muted">Explained by {failure.explainedBy}. The explanation is in the report.</p>
      )}
      {failure?.error && <p className="mt-2 text-xs text-fail">{failure.error}</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        {row.outcome === 'failed' && (
          <button
            type="button"
            className={quietButton}
            disabled={!hasModel || explaining}
            title={hasModel ? undefined : 'Choose a model on the Report tab first'}
            aria-label={`${failure?.explainedBy ? 'Explain again' : 'Explain this'}: ${row.title}`}
            onClick={() => void requestPreview(row.id)}
          >
            {failure?.explainedBy ? 'Explain again' : 'Explain this'}
          </button>
        )}
        <button type="button" className={quietButton} onClick={() => showTest(row.id)}>
          Show in report
        </button>
        <button type="button" className={quietButton} disabled={busy} onClick={runThis}>
          Run this test
        </button>
      </div>
    </section>
  )
}
