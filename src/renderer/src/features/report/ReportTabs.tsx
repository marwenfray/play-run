import { reportStore, useReport, useRun } from '../../stores'
import type { ReportTab } from '../../stores/report-store'
import { ThemeSwitch } from '../settings/ThemeSwitch'

const TABS: { id: ReportTab; label: string }[] = [
  { id: 'run', label: 'Run' },
  { id: 'report', label: 'Report' },
  { id: 'summary', label: 'Summary' }
]

/** Run: the live output, then the timeline. Report: the full HTML report. Summary: the run in numbers. */
export function ReportTabs() {
  const current = useReport((s) => s.tab)
  const runId = useRun((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')

  const open = (id: ReportTab) => {
    const store = reportStore.getState()
    if (id === 'run') store.showRun()
    else if (finished && runId) void (id === 'summary' ? store.showSummary(runId) : store.showReport(runId))
    // Without a finished run there is nothing to load; the tab says so.
    else reportStore.setState({ tab: id })
  }

  return (
    <div className="flex shrink-0 items-center gap-5 border-b border-rule pr-3 pl-5">
      <div className="flex gap-5" role="tablist" aria-label="Run results">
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
      <span className="flex-1" />
      <ThemeSwitch />
    </div>
  )
}
