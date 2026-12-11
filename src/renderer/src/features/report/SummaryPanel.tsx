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
  passed: 'bg-pass/15 text-pass',
  failed: 'bg-fail/15 text-fail',
  flaky: 'bg-warn/15 text-warn',
  skipped: 'bg-muted/15 text-muted'
}

function Card(props: { label: string; value: string | number; tone?: string; small?: boolean }) {
  return (
    <div className="rounded-lg border border-rule bg-panel p-4 text-center">
      <dd className={`${props.small ? 'text-2xl' : 'text-3xl'} leading-none font-bold ${props.tone ?? ''}`}>
        {props.value}
      </dd>
      <dt className="mt-1.5 text-[11px] tracking-wide text-muted uppercase">{props.label}</dt>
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
      <dl className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(108px,1fr))] gap-3">
        <Card label="Total" value={summary.total} tone="text-cue" />
        <Card label="Passed" value={summary.counts.passed} tone="text-pass" />
        <Card label="Failed" value={summary.counts.failed} tone="text-fail" />
        <Card label="Flaky" value={summary.counts.flaky} tone="text-warn" />
        <Card label="Skipped" value={summary.counts.skipped} tone="text-warn" />
        <Card label="Elapsed Time" value={formatDuration(summary.elapsedMs)} small />
        <Card label="Total Test Time" value={formatDuration(summary.testTimeMs)} small />
      </dl>

      {summary.rows.length === 0 ? (
        <p className="text-muted">This run did not run any tests.</p>
      ) : (
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="text-left text-[11px] tracking-wide text-muted uppercase">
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
                <td className="border-b border-rule px-3 py-2 break-all text-muted">{row.file}</td>
                <td className="border-b border-rule px-3 py-2">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${outcomeTone[row.outcome]}`}
                  >
                    {row.outcome}
                  </span>
                </td>
                <td className="border-b border-rule px-3 py-2 whitespace-nowrap text-muted">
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
