import type { RunSettings } from '../../../../shared/types'
import { canCancel, isActive, type RunState } from '../../stores/run-store'
import {
  layoutStore,
  modelsStore,
  runStore,
  useLayout,
  useReport,
  useRun,
  useWorkspace,
  workspaceStore
} from '../../stores'
import { formatDuration } from '../run/timeline-layout'

// The words stay lowercase in the markup: the end-to-end tests read them.
const STATES: Record<RunState['status'], { text: string; mark: string; tone: string }> = {
  idle: { text: 'ready', mark: '○', tone: 'text-muted' },
  queued: { text: 'queued', mark: '◌', tone: 'text-muted' },
  running: { text: 'running', mark: '●', tone: 'text-ink' },
  passed: { text: 'passed', mark: '✓', tone: 'text-pass' },
  failed: { text: 'failed', mark: '✕', tone: 'text-fail' },
  cancelled: { text: 'cancelled', mark: '○', tone: 'text-muted' },
  error: { text: 'error', mark: '✕', tone: 'text-fail' }
}

/** What the next run will do, in words. */
function describeOptions(settings: RunSettings, hasProjects: boolean): string {
  const parts = [
    hasProjects
      ? settings.projects.length > 0
        ? settings.projects.join(', ')
        : 'all projects'
      : settings.browser
        ? `${settings.browser} browser`
        : 'config browsers',
    settings.mode === 'ui' ? 'UI mode' : settings.mode,
    settings.workers === null ? 'auto workers' : `${settings.workers} workers`
  ]
  if (settings.grep) parts.push(`matching ${settings.grep}`)
  return parts.join(' · ')
}

/** The bar along the top: the project, how the last run went, what the next will do. */
export function RunControls() {
  const error = useRun((s) => s.error)
  const status = useRun((s) => s.status)
  const runId = useRun((s) => s.runId)
  const active = useRun(isActive)
  const cancellable = useRun(canCancel)
  const workspace = useWorkspace((s) => s.workspace)
  const settings = useWorkspace((s) => s.settings)
  const hasProjects = useWorkspace((s) => (s.listing?.projects.length ?? 0) > 0)
  const ready = Boolean(workspace?.trusted)
  const view = useReport((s) => (s.runId !== null && s.runId === runId ? s.view : null))
  const optionsOpen = useLayout((s) => s.optionsOpen)

  const run = () => {
    const { workspace, settings, selection } = workspaceStore.getState()
    if (workspace) void runStore.getState().start(workspace.id, settings, selection)
  }

  const state = STATES[status]
  let counts = ''
  if (view && !active) {
    const { counts: c, total, elapsedMs } = view.summary
    counts = [
      c.failed > 0 ? `${c.failed} of ${total} failed` : `${c.passed} of ${total} passed`,
      c.flaky > 0 ? `${c.flaky} flaky` : '',
      c.skipped > 0 ? `${c.skipped} skipped` : '',
      formatDuration(elapsedMs)
    ]
      .filter(Boolean)
      .join(' · ')
  }

  return (
    <>
      <header className="flex shrink-0 items-center gap-4 border-b border-rule bg-bench py-2 pr-3 pl-4">
        <div className="flex min-w-0 items-baseline gap-3">
          {workspace ? (
            <h1
              className="min-w-0 truncate font-condensed text-[15px] font-semibold"
              title={`${workspace.configPath} (Playwright ${workspace.playwrightVersion})`}
            >
              {workspace.name}
            </h1>
          ) : (
            <span className="font-condensed text-[15px] font-semibold">Play Run</span>
          )}
          <span className={`flex items-baseline gap-1.5 whitespace-nowrap ${state.tone}`}>
            <span aria-hidden="true">{state.mark}</span>
            <span role="status" data-testid="run-status" className="font-semibold capitalize">
              {state.text}
            </span>
          </span>
          {counts && <span className="truncate text-muted tabular-nums">{counts}</span>}
        </div>
        <span className="flex-1" />
        {ready && (
          <button
            type="button"
            className="min-w-0 truncate rounded px-2 py-1 text-muted hover:bg-hover hover:text-ink"
            aria-expanded={optionsOpen}
            aria-controls="run-options"
            title={optionsOpen ? 'Hide the run options' : 'Show the run options'}
            onClick={() => layoutStore.getState().toggleOptions()}
          >
            {describeOptions(settings, hasProjects)}
            <span aria-hidden="true" className="ml-1.5 text-[10px]">
              {optionsOpen ? '▴' : '▾'}
            </span>
          </button>
        )}
        <button
          className="rounded bg-cue px-4 py-1.5 font-semibold whitespace-nowrap text-on-cue hover:bg-cue-strong"
          disabled={!ready || active}
          onClick={run}
        >
          Run tests
        </button>
        <button
          className="rounded px-3 py-1.5 whitespace-nowrap text-fail hover:bg-fail/10"
          disabled={!cancellable}
          onClick={() => void runStore.getState().cancel()}
        >
          Cancel
        </button>
        <button
          className="rounded px-3 py-1.5 whitespace-nowrap text-muted hover:bg-hover hover:text-ink"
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
