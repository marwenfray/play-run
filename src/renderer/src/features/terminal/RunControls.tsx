import { canCancel, isActive } from '../../stores/run-store'
import { modelsStore, runStore, useRun, useWorkspace, workspaceStore } from '../../stores'

/** The bar along the top: the name, the folder, Run and Cancel, and Settings. */
export function RunControls() {
  const error = useRun((s) => s.error)
  const active = useRun(isActive)
  const cancellable = useRun(canCancel)
  const ready = useWorkspace((s) => Boolean(s.workspace?.trusted))
  const workspace = useWorkspace((s) => s.workspace)

  const run = () => {
    const { workspace, settings, selection } = workspaceStore.getState()
    if (workspace) void runStore.getState().start(workspace.id, settings, selection)
  }

  return (
    <>
      <header className="flex shrink-0 items-center gap-3 border-b border-rule bg-panel px-4 py-2.5">
        <span className="text-[15px] font-bold tracking-wide whitespace-nowrap text-cue">
          Play <span className="text-ink">Run</span>
        </span>
        {workspace && (
          <h1
            className="min-w-0 truncate text-muted"
            title={`${workspace.configPath} (Playwright ${workspace.playwrightVersion})`}
          >
            {workspace.name}
          </h1>
        )}
        <span className="flex-1" />
        <button
          className="flex items-center gap-1.5 rounded-md bg-cue px-4 py-1.5 font-semibold whitespace-nowrap text-white hover:bg-cue-strong"
          disabled={!ready || active}
          onClick={run}
        >
          <span aria-hidden="true">▶</span> Run tests
        </button>
        <button
          className="flex items-center gap-1.5 rounded-md bg-fail px-4 py-1.5 font-semibold whitespace-nowrap text-white hover:bg-red-600"
          disabled={!cancellable}
          onClick={() => void runStore.getState().cancel()}
        >
          <span aria-hidden="true">■</span> Cancel
        </button>
        <button
          className="rounded-md border border-rule px-3 py-1.5 font-semibold whitespace-nowrap hover:bg-hover"
          onClick={() => void modelsStore.getState().openSettings()}
        >
          Settings
        </button>
      </header>
      {error && (
        <p className="border-b border-rule px-4 py-2 whitespace-pre-wrap text-fail" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
