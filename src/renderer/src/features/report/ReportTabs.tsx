import { reportStore, useReport, useRun } from '../../stores'
import type { ReportTab } from '../../stores/report-store'

const tab = 'border-b-2 px-4 py-2 font-condensed text-[13.5px] tracking-wide transition-colors'
const tone = (selected: boolean) =>
  selected ? 'border-cue font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'

const TABS: { id: ReportTab; label: string }[] = [
  { id: 'output', label: 'Terminal' },
  { id: 'report', label: 'HTML Report' },
  { id: 'summary', label: 'Results Summary' }
]

/** Switches between the live output, the report and the summary of a finished run. */
export function ReportTabs() {
  const current = useReport((s) => s.tab)
  const runId = useRun((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')

  const open = (id: ReportTab) => {
    // Without a finished run there is nothing to load; the tab says so.
    if (id === 'output' || !finished || !runId) reportStore.getState().showTab(id)
    else if (id === 'report') void reportStore.getState().showReport(runId)
    else void reportStore.getState().showSummary(runId)
  }

  return (
    <div
      className="flex shrink-0 border-b border-rule bg-panel px-2"
      role="tablist"
      aria-label="Run results"
    >
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={current === id}
          className={`${tab} ${tone(current === id)}`}
          onClick={() => open(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
