import { createContext, useContext, useMemo, useState } from 'react'
import type { Outcome } from '../../../../shared/report'
import type { RunTarget, SuiteNode } from '../../../../shared/types'
import { useReport, useRun, useWorkspace, workspaceStore } from '../../stores'
import { MARKS } from '../run/Timeline'
import { resultsByTarget, type TreeResults } from './tree-results'

const Results = createContext<TreeResults | null>(null)

const tone: Record<Outcome, string> = {
  passed: 'text-pass',
  failed: 'text-fail',
  flaky: 'text-warn',
  skipped: 'text-muted'
}

/** The last run's result beside a file or test; a blank space before any run. */
function Mark({ outcome }: { outcome: Outcome | null }) {
  return (
    <span
      className={`w-4 shrink-0 text-center text-xs ${outcome ? tone[outcome] : ''}`}
      role={outcome ? 'img' : undefined}
      aria-label={outcome ?? undefined}
      title={outcome ? `Last run: ${outcome}` : undefined}
    >
      {outcome ? MARKS[outcome] : ''}
    </span>
  )
}

const row =
  'flex min-w-0 flex-1 items-center truncate border-l-2 border-transparent px-1.5 py-0.5 text-left transition-colors ' +
  'hover:bg-hover aria-pressed:border-cue aria-pressed:bg-hover aria-pressed:font-semibold'

/** A row that picks a file or a test. Ctrl (or Cmd) adds to the selection instead of replacing it. */
function Pick({ target, children, title }: { target: RunTarget; children: React.ReactNode; title?: string }) {
  const picked = useWorkspace((s) =>
    s.selection.some((t) => t.file === target.file && t.line === target.line)
  )
  return (
    <button
      type="button"
      className={row}
      aria-pressed={picked}
      title={title}
      onClick={(e) => workspaceStore.getState().select(target, e.ctrlKey || e.metaKey)}
    >
      {children}
    </button>
  )
}

function Arrow({ open, onToggle }: { open: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      className="w-4 shrink-0 text-[10px] text-muted hover:text-ink"
      aria-label={open ? 'Collapse' : 'Expand'}
      aria-expanded={open}
      onClick={onToggle}
    >
      {open ? '▼' : '▶'}
    </button>
  )
}

function Tests({ suite }: { suite: SuiteNode }) {
  const results = useContext(Results)
  return (
    <ul className="ml-2 border-l border-rule pl-2">
      {suite.tests.map((test) => (
        <li key={`${test.line}:${test.title}`} className="flex items-center">
          <Mark outcome={results?.test(suite.file, test.line) ?? null} />
          <Pick target={{ file: suite.file, line: test.line }} title={`${suite.file}:${test.line}`}>
            <span className="truncate text-xs">{test.title}</span>
            {test.tags.map((tag) => (
              <span key={tag} className="ml-1.5 shrink-0 font-mono text-[11px] text-muted">
                @{tag}
              </span>
            ))}
          </Pick>
        </li>
      ))}
      {suite.suites.map((child) => (
        <Group key={`${child.file}:${child.title}`} suite={child} />
      ))}
    </ul>
  )
}

/** A describe block: it groups tests, and is not something to run on its own. */
function Group({ suite }: { suite: SuiteNode }) {
  const [open, setOpen] = useState(true)
  return (
    <li>
      <div className="flex items-center">
        <Arrow open={open} onToggle={() => setOpen(!open)} />
        <span className="truncate px-1.5 py-0.5 text-xs text-muted italic" title={suite.title}>
          {suite.title}
        </span>
      </div>
      {open && <Tests suite={suite} />}
    </li>
  )
}

function File({ suite }: { suite: SuiteNode }) {
  const [open, setOpen] = useState(false)
  const results = useContext(Results)
  return (
    <li>
      <div className="flex items-center">
        <Arrow open={open} onToggle={() => setOpen(!open)} />
        <Mark outcome={results?.file(suite.file) ?? null} />
        <Pick target={{ file: suite.file, line: null }} title={suite.file}>
          <span className="truncate font-mono text-[12.5px]">{suite.title}</span>
        </Pick>
      </div>
      {open && <Tests suite={suite} />}
    </li>
  )
}

export function TestTree({ suites }: { suites: SuiteNode[] }) {
  const runId = useRun((s) => s.runId)
  const rows = useReport((s) => (s.runId !== null && s.runId === runId ? s.view?.summary.rows : undefined))
  const results = useMemo(() => (rows ? resultsByTarget(rows) : null), [rows])
  if (suites.length === 0) return <p className="text-muted">No tests found.</p>
  return (
    <Results.Provider value={results}>
      <ul>
        {suites.map((suite) => (
          <File key={suite.file} suite={suite} />
        ))}
      </ul>
    </Results.Provider>
  )
}
