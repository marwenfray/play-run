import { canCancel, isActive, type RunState } from '../../stores/run-store'
import { runStore, useRun, useWorkspace, workspaceStore } from '../../stores'

const cue: Record<RunState['status'], { text: string; tone: string }> = {
  idle: { text: 'ready', tone: 'bg-rule' },
  queued: { text: 'queued', tone: 'bg-cue motion-safe:animate-pulse' },
  running: { text: 'running', tone: 'bg-cue motion-safe:animate-pulse' },
  passed: { text: 'passed', tone: 'bg-pass' },
  failed: { text: 'failed', tone: 'bg-fail' },
  cancelled: { text: 'cancelled', tone: 'bg-muted' },
  error: { text: 'error', tone: 'bg-fail' }
}

/** Run and Cancel, above the cue light that shows where the run stands. */
export function RunControls() {
  const status = useRun((s) => s.status)
  const error = useRun((s) => s.error)
  const active = useRun(isActive)
  const cancellable = useRun(canCancel)
  const ready = useWorkspace((s) => Boolean(s.workspace?.trusted))

  const run = () => {
    const { workspace, settings } = workspaceStore.getState()
    if (workspace) void runStore.getState().start(workspace.id, settings)
  }

  return (
    <>
      <div className="flex items-center gap-2 px-4 pb-3">
        <button
          className="rounded bg-cue px-5 py-1.5 font-semibold text-bench"
          disabled={!ready || active}
          onClick={run}
        >
          Run tests
        </button>
        <button
          className="rounded border border-rule px-4 py-1.5"
          disabled={!cancellable}
          onClick={() => void runStore.getState().cancel()}
        >
          Cancel
        </button>
        <p className="ml-auto text-base font-semibold" role="status" data-testid="run-status">
          {cue[status].text}
        </p>
      </div>
      <div className={`h-1.5 shrink-0 ${cue[status].tone}`} aria-hidden="true" />
      {error && (
        <p className="border-b border-rule px-4 py-2 whitespace-pre-wrap text-fail" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
