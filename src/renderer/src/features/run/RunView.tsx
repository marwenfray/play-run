import { useEffect } from 'react'
import { reportStore, useReport, useRun } from '../../stores'
import { TerminalView } from '../terminal/TerminalView'
import { TestDetail } from './TestDetail'
import { Timeline } from './Timeline'
import { nextFailure } from './timeline-layout'

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))

/**
 * The run as it happens, then as it went: the terminal while tests run; afterwards the
 * timeline and the selected test, with the terminal folded into a drawer.
 */
export function RunView({ hidden }: { hidden: boolean }) {
  const runId = useRun((s) => s.runId)
  const finished = useRun((s) => s.status === 'passed' || s.status === 'failed')
  const view = useReport((s) => (s.runId !== null && s.runId === runId ? s.view : null))
  const selected = useReport((s) => s.selected)
  const terminalOpen = useReport((s) => s.terminalOpen)
  const error = useReport((s) => s.error)
  const { select, toggleTerminal } = reportStore.getState()

  const results = finished && view ? view.summary : null
  const row = results?.rows.find((r) => r.id === selected) ?? null
  const failure = view?.failed.find((f) => f.testId === selected)

  // F jumps to the next failure.
  useEffect(() => {
    if (hidden || !results) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      const next = nextFailure(results.rows, reportStore.getState().selected)
      if (next) {
        e.preventDefault()
        select(next)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hidden, results, select])

  return (
    <div className={hidden ? 'hidden' : 'flex min-h-0 flex-1 flex-col'}>
      {finished && !view && error && (
        <p className="border-b border-rule bg-fail/10 px-5 py-2 whitespace-pre-wrap text-fail" role="alert">
          {error}
        </p>
      )}
      {results && (
        <div className="min-h-0 flex-1 overflow-auto" data-testid="run-results">
          <Timeline summary={results} selected={selected} onSelect={select} />
          {row && <TestDetail row={row} failure={failure} />}
          {results.rows.some((r) => r.outcome === 'failed') && (
            <p className="px-5 pb-4 text-xs text-muted">
              Press F for the next failure, or the arrow keys to move along the timeline.
            </p>
          )}
        </div>
      )}
      {results && (
        <button
          type="button"
          className="flex shrink-0 items-center gap-2 border-t border-rule bg-panel px-5 py-1.5 text-left text-xs text-muted hover:text-ink"
          aria-expanded={terminalOpen}
          onClick={toggleTerminal}
        >
          Terminal
          <span aria-hidden="true">{terminalOpen ? '▾' : '▴'}</span>
        </button>
      )}
      {/* Always mounted, so no output is lost while results or the report are shown. */}
      <div
        className={
          results
            ? terminalOpen
              ? 'flex h-72 shrink-0 flex-col'
              : 'hidden'
            : 'flex min-h-0 flex-1 flex-col'
        }
      >
        <TerminalView />
      </div>
    </div>
  )
}
