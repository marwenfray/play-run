import { useEffect } from 'react'
import { ReportPanel } from '../features/report/ReportPanel'
import { ReportTabs } from '../features/report/ReportTabs'
import { EnvironmentBar } from '../features/run-config/EnvironmentBar'
import { RunOptionsForm } from '../features/run-config/RunOptionsForm'
import { RunControls } from '../features/terminal/RunControls'
import { TerminalView } from '../features/terminal/TerminalView'
import { TrustPrompt } from '../features/workspace/TrustPrompt'
import { WorkspacePanel } from '../features/workspace/WorkspacePanel'
import { runStore, useReport, useRun, useWorkspace, workspaceStore } from '../stores'
import { isActive } from '../stores/run-store'

export function App() {
  const workspace = useWorkspace((s) => s.workspace)
  const error = useWorkspace((s) => s.error)
  const listingErrors = useWorkspace((s) => s.listing?.errors)
  const busy = useRun(isActive)
  const showingReport = useReport((s) => s.tab === 'report')

  useEffect(() => {
    void workspaceStore.getState().loadRecents()
    void runStore.getState().restore()
  }, [])

  return (
    <div className="flex h-full">
      <WorkspacePanel />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="px-4 pt-3 pb-3">
          <h1 className="truncate text-lg font-semibold">{workspace?.name ?? 'Play Run'}</h1>
          {workspace && (
            <p className="truncate font-mono text-xs text-muted" title={workspace.configPath}>
              {workspace.configPath} (Playwright {workspace.playwrightVersion})
            </p>
          )}
        </header>
        <TrustPrompt />
        {error && (
          <p className="px-4 pb-3 whitespace-pre-wrap text-fail" role="alert">
            {error}
          </p>
        )}
        {listingErrors && listingErrors.length > 0 && (
          <pre
            className="mx-4 mb-3 max-h-32 overflow-auto font-mono text-xs whitespace-pre-wrap text-fail"
            role="alert"
          >
            {listingErrors.join('\n\n')}
          </pre>
        )}
        {workspace?.trusted && !showingReport && (
          <fieldset
            className="flex max-h-[55%] shrink-0 flex-col gap-3 overflow-auto px-4 pb-3"
            disabled={busy}
          >
            <EnvironmentBar />
            <RunOptionsForm />
          </fieldset>
        )}
        <RunControls />
        <ReportTabs />
        {/* The terminal stays mounted, so no output is lost while the report is open. */}
        <div className={showingReport ? 'hidden' : 'flex min-h-0 flex-1 flex-col'}>
          <TerminalView />
        </div>
        {showingReport && <ReportPanel />}
      </main>
    </div>
  )
}
