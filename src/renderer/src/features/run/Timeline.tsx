import { useMemo, useRef } from 'react'
import type { Outcome, ReportSummary } from '../../../../shared/report'
import { formatDuration, layoutTimeline } from './timeline-layout'

const LANE = 24
const GAP = 6

export const MARKS: Record<Outcome, string> = { passed: '✓', failed: '✕', flaky: '◐', skipped: '○' }

const lettering: Record<Outcome, string> = {
  passed: 'text-on-result',
  failed: 'text-on-result',
  flaky: 'text-[#1b1408]',
  skipped: 'text-muted'
}

/** One lane per worker; each attempt sits where it ran, as wide as it took. */
export function Timeline({
  summary,
  selected,
  onSelect
}: {
  summary: ReportSummary
  selected: string | null
  onSelect(testId: string): void
}) {
  const timeline = useMemo(() => layoutTimeline(summary), [summary])
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  // Keyboard order is the order things ran.
  const order = useMemo(
    () => [...timeline.blocks].sort((a, b) => a.left - b.left || a.lane - b.lane),
    [timeline]
  )

  if (timeline.lanes === 0) {
    return <p className="px-5 py-4 text-muted">This run did not run any tests.</p>
  }

  const key = (testId: string, attempt: number) => `${testId}#${attempt}`
  const move = (from: number, step: number) => {
    const next = order[(from + step + order.length) % order.length]
    buttons.current.get(key(next.testId, next.attempt))?.focus()
    onSelect(next.testId)
  }
  const height = timeline.lanes * LANE + (timeline.lanes - 1) * GAP
  const middle = (lane: number) => lane * (LANE + GAP) + LANE / 2

  return (
    <section aria-label="Timeline" className="px-5 pt-4 pb-2">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          {formatDuration(summary.elapsedMs)} on the clock, {formatDuration(summary.testTimeMs)} of test
          time
        </span>
        <span className="flex-1" />
        {(['failed', 'flaky', 'passed', 'skipped'] as const).map((outcome) => (
          <span key={outcome} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-4 rounded-sm result-${outcome}`} aria-hidden="true" />
            {MARKS[outcome]} {outcome}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2">
        <div className="flex flex-col text-xs text-muted" style={{ gap: GAP }}>
          {Array.from({ length: timeline.lanes }, (_, lane) => (
            <span key={lane} className="flex items-center" style={{ height: LANE }}>
              Worker {lane + 1}
            </span>
          ))}
        </div>

        <div
          className="relative"
          style={{ height }}
          onKeyDown={(e) => {
            const index = order.findIndex(
              (b) => document.activeElement === buttons.current.get(key(b.testId, b.attempt))
            )
            if (index < 0) return
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') move(index, 1)
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') move(index, -1)
            else return
            e.preventDefault()
          }}
        >
          {Array.from({ length: timeline.lanes }, (_, lane) => (
            <div
              key={lane}
              className="absolute inset-x-0 rounded-sm bg-lane"
              style={{ top: lane * (LANE + GAP), height: LANE }}
            />
          ))}

          {timeline.blocks.map((block) => {
            const isSelected = block.testId === selected
            return (
              <button
                key={key(block.testId, block.attempt)}
                ref={(node) => {
                  if (node) buttons.current.set(key(block.testId, block.attempt), node)
                  else buttons.current.delete(key(block.testId, block.attempt))
                }}
                type="button"
                className={`absolute overflow-hidden rounded-sm px-1.5 text-left font-mono text-[11px] leading-6 whitespace-nowrap result-${block.outcome} ${lettering[block.outcome]} ${
                  isSelected ? 'z-10 ring-2 ring-cue ring-offset-2 ring-offset-bench' : 'hover:brightness-110'
                }`}
                style={{
                  left: `${block.left}%`,
                  width: `${block.width}%`,
                  top: block.lane * (LANE + GAP),
                  height: LANE
                }}
                aria-label={`${block.title}, ${block.outcome}${block.attempt > 0 ? `, retry ${block.attempt}` : ''}, ${formatDuration(block.durationMs)}`}
                aria-pressed={isSelected}
                title={`${block.title}\n${block.outcome}${block.attempt > 0 ? ` (retry ${block.attempt})` : ''} · ${formatDuration(block.durationMs)}`}
                onClick={() => onSelect(block.testId)}
              >
                {MARKS[block.outcome]} {block.title}
              </button>
            )
          })}

          {timeline.links.length > 0 && (
            <svg
              className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
              viewBox={`0 0 100 ${height}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {timeline.links.map((link) => {
                const y1 = middle(link.fromLane)
                const y2 = middle(link.toLane)
                const bend = Math.max((link.to - link.from) / 2, 0.5)
                return (
                  <path
                    key={`${link.testId}${link.to}`}
                    d={`M${link.from} ${y1} C${link.from + bend} ${y1} ${link.to - bend} ${y2} ${link.to} ${y2}`}
                    fill="none"
                    stroke="var(--color-warn)"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}
            </svg>
          )}
        </div>

        <span />
        <div className="relative mt-1 h-4 text-[11px] text-muted" aria-hidden="true">
          {timeline.ticks.map((tick, index) => (
            <span
              key={tick.at}
              className="absolute whitespace-nowrap"
              style={{
                left: `${tick.at}%`,
                transform: index === 0 ? 'none' : index === 4 ? 'translateX(-100%)' : 'translateX(-50%)'
              }}
            >
              {tick.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
