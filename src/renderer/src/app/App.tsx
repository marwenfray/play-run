import { useEffect } from 'react'
import { PreviewDialog } from '../features/report/PreviewDialog'
import { ReportPanel } from '../features/report/ReportPanel'
import { ReportTabs } from '../features/report/ReportTabs'
import { SummaryPanel } from '../features/report/SummaryPanel'
import { FilterBar } from '../features/run-config/FilterBar'
import { RunOptionsForm } from '../features/run-config/RunOptionsForm'
import { RunView } from '../features/run/RunView'
import { SettingsDialog } from '../features/settings/SettingsDialog'
import { RunControls } from '../features/terminal/RunControls'
import { StatusBar } from '../features/terminal/StatusBar'
import { TrustPrompt } from '../features/workspace/TrustPrompt'
import { WorkspacePanel } from '../features/workspace/WorkspacePanel'
import {
  modelsStore,
  runStore,
  useLayout,
  useReport,
  useRun,
  useWorkspace,
  workspaceStore
} from '../stores'
import { isActive } from '../stores/run-store'

export function App() {
  const workspace = useWorkspace((s) => s.workspace)
  const error = useWorkspace((s) => s.error)
  const listingErrors = useWorkspace((s) => s.listing?.errors)
  const busy = useRun(isActive)
  const tab = useReport((s) => s.tab)
  const optionsOpen = useLayout((s) => s.optionsOpen)

  useEffect(() => {
    void workspaceStore.getState().loadRecents()
    void runStore.getState().restore()
    // The model picker needs the list before Settings is ever opened.
    void modelsStore.getState().load()
  }, [])

  return (
    <div className="flex h-full flex-col">
      <RunControls />
      <div className="flex min-h-0 flex-1">
        <WorkspacePanel />
        <main className="flex min-w-0 flex-1 flex-col">
          <TrustPrompt />
          {error && (
            <p className="px-5 py-2 whitespace-pre-wrap text-fail" role="alert">
              {error}
            </p>
          )}
          {listingErrors && listingErrors.length > 0 && (
            <pre
              className="mx-5 my-2 max-h-32 overflow-auto font-mono text-xs whitespace-pre-wrap text-fail"
              role="alert"
            >
              {listingErrors.join('\n\n')}
            </pre>
          )}
          {workspace?.trusted && optionsOpen && (
            <fieldset
              id="run-options"
              className="max-h-[50%] min-w-0 shrink-0 overflow-auto border-b border-rule bg-panel"
              disabled={busy}
            >
              <legend className="sr-only">Run options</legend>
              <RunOptionsForm />
              <FilterBar />
            </fieldset>
          )}
          <ReportTabs />
          <RunView hidden={tab !== 'run'} />
          {tab === 'summary' && <SummaryPanel />}
          {tab === 'report' && <ReportPanel />}
        </main>
      </div>
      <StatusBar />
      <SettingsDialog />
      <PreviewDialog />
    </div>
  )
}
