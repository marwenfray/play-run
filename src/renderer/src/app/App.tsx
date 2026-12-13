import { useEffect } from 'react'
import { ReportPanel } from '../features/report/ReportPanel'
import { ReportTabs } from '../features/report/ReportTabs'
import { SummaryPanel } from '../features/report/SummaryPanel'
import { FilterBar } from '../features/run-config/FilterBar'
import { RunOptionsForm } from '../features/run-config/RunOptionsForm'
import { SettingsDialog } from '../features/settings/SettingsDialog'
import { RunControls } from '../features/terminal/RunControls'
import { StatusBar } from '../features/terminal/StatusBar'
import { TerminalView } from '../features/terminal/TerminalView'
import { TrustPrompt } from '../features/workspace/TrustPrompt'
import { WorkspacePanel } from '../features/workspace/WorkspacePanel'
import { modelsStore, runStore, useReport, useRun, useWorkspace, workspaceStore } from '../stores'
import { isActive } from '../stores/run-store'

export function App() {
  const workspace = useWorkspace((s) => s.workspace)
  const error = useWorkspace((s) => s.error)
  const listingErrors = useWorkspace((s) => s.listing?.errors)
  const busy = useRun(isActive)
  const tab = useReport((s) => s.tab)

  useEffect(() => {
    void workspaceStore.getState().loadRecents()
    void runStore.getState().restore()
    // The Report tab's model picker needs the list before Settings is ever opened.
    void modelsStore.getState().load()
  }, [])

  // Only the live output is shown next to the options; the results want the room.
  const showingResults = tab !== 'output'

  return (
    <div className="flex h-full flex-col">
      <RunControls />
      <div className="flex min-h-0 flex-1">
        <WorkspacePanel />
        <main className="flex min-w-0 flex-1 flex-col">
          <TrustPrompt />
          {error && (
            <p className="px-4 py-2 whitespace-pre-wrap text-fail" role="alert">
              {error}
            </p>
          )}
          {listingErrors && listingErrors.length > 0 && (
            <pre
              className="mx-4 my-2 max-h-32 overflow-auto font-mono text-xs whitespace-pre-wrap text-fail"
              role="alert"
            >
              {listingErrors.join('\n\n')}
            </pre>
          )}
          {workspace?.trusted && !showingResults && (
            <fieldset className="max-h-[55%] min-w-0 shrink-0 overflow-auto" disabled={busy}>
              <RunOptionsForm />
              <FilterBar />
            </fieldset>
          )}
          <ReportTabs />
          {/* The terminal stays mounted, so no output is lost while a report is open. */}
          <div className={tab === 'output' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <TerminalView />
          </div>
          {tab === 'report' && <ReportPanel />}
          {tab === 'summary' && <SummaryPanel />}
        </main>
      </div>
      <StatusBar />
      <SettingsDialog />
    </div>
  )
}
