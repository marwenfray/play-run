import { reportStore, useReport, useRun } from '../../stores'

const tab = 'border-b-2 px-3 py-1.5'
const tone = (selected: boolean) =>
  selected ? 'border-cue font-semibold' : 'border-transparent text-muted'

/** Switches between the live output and the report of the finished run. */
export function ReportTabs() {
  const current = useReport((s) => s.tab)
  const runId = useRun((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')

  return (
    <div className="flex gap-1 border-b border-rule px-3" role="tablist" aria-label="Run results">
      <button
        type="button"
        role="tab"
        aria-selected={current === 'output'}
        className={`${tab} ${tone(current === 'output')}`}
        onClick={() => reportStore.getState().showOutput()}
      >
        Output
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={current === 'report'}
        className={`${tab} ${tone(current === 'report')}`}
        disabled={!finished || !runId}
        onClick={() => runId && void reportStore.getState().showReport(runId)}
      >
        Report
      </button>
    </div>
  )
}
