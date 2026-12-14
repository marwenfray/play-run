import { reportStore, useReport, useRun } from '../../stores'
import type { ReportTab } from '../../stores/report-store'

const TABS: { id: ReportTab; label: string }[] = [
  { id: 'run', label: 'Run' },
  { id: 'report', label: 'Report' }
]

/** Run: the live output, then the timeline. Report: the full HTML report of a finished run. */
export function ReportTabs() {
  const current = useReport((s) => s.tab)
  const runId = useRun((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')

  const open = (id: ReportTab) => {
    if (id === 'run') reportStore.getState().showRun()
    else if (finished && runId) void reportStore.getState().showReport(runId)
    // Without a finished run there is nothing to load; the tab says so.
    else reportStore.setState({ tab: 'report' })
  }

  return (
    <div className="flex shrink-0 gap-5 border-b border-rule px-5" role="tablist" aria-label="Run results">
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={current === id}
          className={`-mb-px border-b-2 py-2 transition-colors ${
            current === id ? 'border-cue font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'
          }`}
          onClick={() => open(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
