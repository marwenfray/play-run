import { useRun, useWorkspace } from '../../stores'
import type { RunState } from '../../stores/run-store'

const states: Record<RunState['status'], { text: string; dot: string }> = {
  idle: { text: 'ready', dot: 'bg-muted' },
  queued: { text: 'queued', dot: 'bg-cue motion-safe:animate-pulse' },
  running: { text: 'running', dot: 'bg-cue motion-safe:animate-pulse' },
  passed: { text: 'passed', dot: 'bg-pass' },
  failed: { text: 'failed', dot: 'bg-fail' },
  cancelled: { text: 'cancelled', dot: 'bg-muted' },
  error: { text: 'error', dot: 'bg-fail' }
}

/** Along the bottom: where the run stands, and what the next one would run. */
export function StatusBar() {
  const status = useRun((s) => s.status)
  const settings = useWorkspace((s) => s.settings)
  const trusted = useWorkspace((s) => Boolean(s.workspace?.trusted))
  const selection = useWorkspace((s) => s.selection)

  let scope = 'Open a folder to begin'
  if (trusted) {
    const picked =
      selection.length === 0
        ? 'No selection: will run all tests'
        : selection.length === 1
          ? `Selected: ${selection[0].file}${selection[0].line === null ? '' : `:${selection[0].line}`}`
          : `Selected ${selection.length} items`
    scope = settings.grep ? `${picked}, matching ${settings.grep}` : picked
  }

  return (
    <footer className="flex shrink-0 items-center gap-3 border-t border-rule bg-panel px-4 py-1.5 text-xs text-muted">
      <span className={`size-2 shrink-0 rounded-full ${states[status].dot}`} aria-hidden="true" />
      <span role="status" data-testid="run-status">
        {states[status].text}
      </span>
      <span className="flex-1" />
      <span className="truncate">{scope}</span>
    </footer>
  )
}
