import { isActive } from '../../stores/run-store'
import { useRun, useWorkspace, workspaceStore } from '../../stores'
import { TestTree } from './TestTree'

export function WorkspacePanel() {
  const { workspace, recents, listing, loading } = {
    workspace: useWorkspace((s) => s.workspace),
    recents: useWorkspace((s) => s.recents),
    listing: useWorkspace((s) => s.listing),
    loading: useWorkspace((s) => s.loading)
  }
  // Switching folders mid-run would detach the output from what is shown.
  const busy = useRun(isActive)
  const picked = useWorkspace((s) => s.selection.length)

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-rule bg-panel">
      <div className="p-3">
        <button
          className="w-full rounded-sm border border-rule bg-bench px-3 py-1.5 font-medium hover:border-muted hover:bg-hover"
          disabled={busy}
          onClick={() => void workspaceStore.getState().pick()}
        >
          Open folder
        </button>
      </div>

      {recents.length > 0 && (
        <nav aria-label="Recent folders" className="max-h-48 overflow-auto px-3 pb-3">
          <h2 className="mb-1 font-condensed text-[13px] font-semibold tracking-wide text-muted">Recent</h2>
          <ul>
            {recents.map((recent) => (
              <li key={recent.id}>
                <button
                  className="w-full truncate border-l-2 border-transparent px-2 py-1 text-left hover:bg-hover aria-[current]:border-cue aria-[current]:bg-hover aria-[current]:text-ink"
                  aria-current={recent.id === workspace?.id || undefined}
                  title={recent.rootPath}
                  disabled={busy}
                  onClick={() => void workspaceStore.getState().openRecent(recent.id)}
                >
                  {recent.name}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <section className="min-h-0 flex-1 overflow-auto border-t border-rule p-3">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-condensed text-[13px] font-semibold tracking-wide text-muted">Tests</h2>
          {picked > 0 && (
            <button
              className="ml-auto rounded-sm px-2 py-0.5 text-cue hover:underline"
              onClick={() => workspaceStore.getState().clearSelection()}
            >
              Clear ({picked})
            </button>
          )}
          {workspace?.trusted && (
            <button
              className="rounded-sm px-2 py-0.5 text-muted hover:text-ink"
              disabled={busy || loading}
              onClick={() => void workspaceStore.getState().refresh()}
            >
              Refresh
            </button>
          )}
        </div>
        {!workspace && <p className="text-muted">Open a Playwright project to see its tests.</p>}
        {workspace && !workspace.trusted && (
          <p className="text-muted">Trust the folder to list its tests.</p>
        )}
        {listing && listing.suites.length > 0 && (
          <p className="mb-2 text-xs text-muted">
            Click to select, Ctrl+click to add. With nothing selected, every test runs.
          </p>
        )}
        {loading && <p className="text-muted">Listing tests…</p>}
        {listing && <TestTree suites={listing.suites} />}
      </section>
    </aside>
  )
}
