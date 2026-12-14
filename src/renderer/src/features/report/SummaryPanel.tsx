import type { Outcome } from '../../../../shared/report'
import { reportStore, useReport, useRun } from '../../stores'
import { MARKS } from '../run/Timeline'
import { formatDuration } from '../run/timeline-layout'
import { NoReport } from './NoReport'

const tone: Record<Outcome, string> = {
  passed: 'text-pass',
  failed: 'text-fail',
  flaky: 'text-warn',
  skipped: 'text-muted'
}

/** One figure with its name under it. */
function Figure(props: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="flex flex-col-reverse gap-1 pr-8">
      <dt className="text-xs text-muted">{props.label}</dt>
      <dd className={`font-condensed text-[26px] leading-none font-semibold tabular-nums ${props.tone ?? ''}`}>
        {props.value}
      </dd>
    </div>
  )
}

/** The finished run in numbers: the counts, the two durations, and one row per test. */
export function SummaryPanel() {
  const view = useReport((s) => s.view)
  const error = useReport((s) => s.error)
  const runId = useReport((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')

  if (!runId || !finished) return <NoReport what="results" />
  if (!view) {
    return error ? (
      <p className="p-5 whitespace-pre-wrap text-fail" role="alert">
        {error}
      </p>
    ) : (
      <p className="p-5 text-muted">Loading the results…</p>
    )
  }

  const { summary } = view
  const openOnTimeline = (testId: string) => {
    reportStore.getState().select(testId)
    reportStore.getState().showRun()
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto px-5 py-4" data-testid="results-summary">
      <dl className="mb-5 flex flex-wrap items-end gap-y-3 border-b border-rule pb-4">
        <Figure label="Total" value={summary.total} />
        <Figure label="Passed" value={summary.counts.passed} tone="text-pass" />
        <Figure label="Failed" value={summary.counts.failed} tone="text-fail" />
        <Figure label="Flaky" value={summary.counts.flaky} tone="text-warn" />
        <Figure label="Skipped" value={summary.counts.skipped} tone="text-muted" />
        <span className="mr-8 h-8 w-px self-center bg-rule" aria-hidden="true" />
        <Figure label="Elapsed time" value={formatDuration(summary.elapsedMs)} />
        <Figure label="Total test time" value={formatDuration(summary.testTimeMs)} />
      </dl>

      {summary.rows.length === 0 ? (
        <p className="text-muted">This run did not run any tests.</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="border-b border-rule py-2 pr-3 font-semibold">Test</th>
              <th className="border-b border-rule px-3 py-2 font-semibold">Project</th>
              <th className="border-b border-rule px-3 py-2 font-semibold">Status</th>
              <th className="border-b border-rule px-3 py-2 font-semibold">Retries</th>
              <th className="border-b border-rule py-2 pl-3 text-right font-semibold">Duration</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.id} className="hover:bg-hover">
                <td className="border-b border-rule py-1.5 pr-3">
                  <button
                    type="button"
                    className="text-left font-mono text-xs break-words hover:underline"
                    title="Show on the timeline"
                    onClick={() => openOnTimeline(row.id)}
                  >
                    {row.title}
                  </button>
                </td>
                <td className="border-b border-rule px-3 py-1.5 text-muted">{row.project}</td>
                <td className={`border-b border-rule px-3 py-1.5 text-xs font-semibold ${tone[row.outcome]}`}>
                  <span aria-hidden="true">{MARKS[row.outcome]} </span>
                  {row.outcome}
                </td>
                <td className="border-b border-rule px-3 py-1.5 text-muted tabular-nums">{row.retries || ''}</td>
                <td className="border-b border-rule py-1.5 pl-3 text-right whitespace-nowrap text-muted tabular-nums">
                  {formatDuration(row.durationMs)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
