import { canCancel, isActive } from '../../stores/run-store'
import { modelsStore, runStore, useRun, useWorkspace, workspaceStore } from '../../stores'
import { CueLight } from './CueLight'

/** The bar along the top: the cue light, the folder, Run and Cancel, and Settings. */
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
      <header className="flex shrink-0 items-center gap-4 border-b border-rule bg-panel py-2 pr-3 pl-4">
        <CueLight />
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-condensed text-[13px] whitespace-nowrap text-muted">Play Run</span>
          {workspace && (
            <>
              <span className="text-rule" aria-hidden="true">
                /
              </span>
              <h1
                className="min-w-0 truncate text-[15px] font-semibold"
                title={`${workspace.configPath} (Playwright ${workspace.playwrightVersion})`}
              >
                {workspace.name}
              </h1>
            </>
          )}
        </div>
        <span className="flex-1" />
        <button
          className="flex items-center gap-2 rounded-sm bg-cue px-4 py-1.5 font-semibold whitespace-nowrap text-on-cue hover:bg-cue-strong"
          disabled={!ready || active}
          onClick={run}
        >
          <span aria-hidden="true" className="text-[10px]">
            ▶
          </span>
          Run tests
        </button>
        <button
          className="flex items-center gap-2 rounded-sm border border-fail/60 px-3 py-1.5 font-medium whitespace-nowrap text-fail hover:bg-fail/10"
          disabled={!cancellable}
          onClick={() => void runStore.getState().cancel()}
        >
          <span aria-hidden="true" className="text-[10px]">
            ■
          </span>
          Cancel
        </button>
        <button
          className="rounded-sm px-3 py-1.5 font-medium whitespace-nowrap text-muted hover:bg-hover hover:text-ink"
          onClick={() => void modelsStore.getState().openSettings()}
        >
          Settings
        </button>
      </header>
      {error && (
        <p className="border-b border-rule bg-fail/10 px-4 py-2 whitespace-pre-wrap text-fail" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
