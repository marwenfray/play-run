import type { CSSProperties } from 'react'
import { useRun } from '../../stores'
import type { RunState } from '../../stores/run-store'

type Cue = { text: string; colour: string; lit: boolean }

// The words stay lowercase in the markup: the end-to-end tests read them.
const cues: Record<RunState['status'], Cue> = {
  idle: { text: 'standby', colour: 'var(--color-cue)', lit: false },
  queued: { text: 'queued', colour: 'var(--color-cue)', lit: true },
  running: { text: 'running', colour: 'var(--color-pass)', lit: true },
  passed: { text: 'passed', colour: 'var(--color-pass)', lit: true },
  failed: { text: 'failed', colour: 'var(--color-fail)', lit: true },
  cancelled: { text: 'cancelled', colour: 'var(--color-muted)', lit: false },
  error: { text: 'error', colour: 'var(--color-fail)', lit: true }
}

/** The lamp in the top bar: standby, running, or stopped on a result. */
export function CueLight() {
  const status = useRun((s) => s.status)
  const cue = cues[status]
  return (
    <div className="flex items-center gap-2.5 border-r border-rule pr-4">
      <span
        className="lamp shrink-0"
        style={{ '--lamp': cue.colour } as CSSProperties}
        data-lit={cue.lit || undefined}
        data-go={status === 'running' || undefined}
        aria-hidden="true"
      />
      <span
        role="status"
        data-testid="run-status"
        className="w-[4.6rem] font-condensed text-[13px] font-semibold tracking-wide capitalize"
        style={{ color: cue.lit ? cue.colour : 'var(--color-muted)' }}
      >
        {cue.text}
      </span>
    </div>
  )
}
