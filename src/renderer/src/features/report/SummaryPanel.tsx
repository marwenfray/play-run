import type { Outcome } from '../../../../shared/report'
import { useReport, useRun } from '../../stores'
import { NoReport } from './NoReport'

/** "850 ms", "4.2 s" or "1.5 min". */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  return `${(ms / 60_000).toFixed(1)} min`
}

const outcomeTone: Record<Outcome, string> = {
  passed: 'text-pass',
  failed: 'text-fail',
  flaky: 'text-warn',
  skipped: 'text-muted'
}

/** One readout on the strip: a big figure over its name, like a meter on a panel. */
function Readout(props: { label: string; value: string | number; tone?: string; small?: boolean }) {
  return (
    <div className="flex flex-col-reverse gap-1 px-5 py-3 first:pl-0">
      <dt className="text-xs text-muted">{props.label}</dt>
      <dd
        className={`font-condensed ${props.small ? 'text-2xl' : 'text-[34px]'} leading-none font-semibold tabular-nums ${props.tone ?? ''}`}
      >
        {props.value}
      </dd>
    </div>
  )
}

/** A dashboard of the finished run: counts, the two durations, and one row per test. */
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
  return (
    <div className="min-h-0 flex-1 overflow-auto p-5" data-testid="results-summary">
      <dl className="mb-6 flex flex-wrap items-end divide-x divide-rule border-b border-rule pb-2">
        <Readout label="Total" value={summary.total} />
        <Readout label="Passed" value={summary.counts.passed} tone="text-pass" />
        <Readout label="Failed" value={summary.counts.failed} tone="text-fail" />
        <Readout label="Flaky" value={summary.counts.flaky} tone="text-warn" />
        <Readout label="Skipped" value={summary.counts.skipped} tone="text-muted" />
        <Readout label="Elapsed time" value={formatDuration(summary.elapsedMs)} small />
        <Readout label="Total test time" value={formatDuration(summary.testTimeMs)} small />
      </dl>

      {summary.rows.length === 0 ? (
        <p className="text-muted">This run did not run any tests.</p>
      ) : (
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="border-b border-rule px-3 py-2 font-semibold">Test</th>
              <th className="border-b border-rule px-3 py-2 font-semibold">Project</th>
              <th className="border-b border-rule px-3 py-2 font-semibold">File</th>
              <th className="border-b border-rule px-3 py-2 font-semibold">Status</th>
              <th className="border-b border-rule px-3 py-2 font-semibold">Duration</th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.id} className="hover:bg-hover">
                <td className="border-b border-rule px-3 py-2 break-words">{row.title}</td>
                <td className="border-b border-rule px-3 py-2 text-muted">{row.project}</td>
                <td className="border-b border-rule px-3 py-2 font-mono text-xs break-all text-muted">
                  {row.file}
                </td>
                <td className="border-b border-rule px-3 py-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${outcomeTone[row.outcome]}`}
                  >
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    {row.outcome}
                  </span>
                </td>
                <td className="border-b border-rule px-3 py-2 whitespace-nowrap text-muted tabular-nums">
                  {(row.durationMs / 1000).toFixed(2)} s
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
