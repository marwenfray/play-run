import type { Outcome, ReportSummary, SummaryRow } from '../../../../shared/report'

/** "850 ms", "4.2 s" or "1.5 min". */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  return `${(ms / 60_000).toFixed(1)} min`
}

/** One attempt drawn on the timeline. Positions are percentages of the run. */
export type Block = {
  testId: string
  attempt: number
  lane: number
  left: number
  width: number
  outcome: Outcome
  title: string
  durationMs: number
}

/** A dotted line from a failed try to its retry. */
export type Link = { testId: string; fromLane: number; from: number; toLane: number; to: number }

export type Timeline = {
  lanes: number
  spanMs: number
  blocks: Block[]
  links: Link[]
  ticks: { at: number; label: string }[]
}

// Narrower than this and a short test disappears in a long run.
const MIN_WIDTH = 0.4

export function layoutTimeline(summary: ReportSummary): Timeline {
  const end = summary.rows.reduce(
    (latest, row) => row.attempts.reduce((m, a) => Math.max(m, a.startMs + a.durationMs), latest),
    summary.elapsedMs
  )
  const spanMs = Math.max(end, 1)
  const pct = (ms: number) => Math.round((ms / spanMs) * 10_000) / 100

  const blocks: Block[] = []
  const links: Link[] = []
  for (const row of summary.rows) {
    row.attempts.forEach((attempt, index) => {
      const left = pct(attempt.startMs)
      blocks.push({
        testId: row.id,
        attempt: index,
        lane: attempt.lane,
        left,
        width: Math.min(Math.max(pct(attempt.durationMs), MIN_WIDTH), 100 - left),
        outcome: attempt.outcome,
        title: row.title,
        durationMs: attempt.durationMs
      })
      const previous = row.attempts[index - 1]
      if (previous) {
        links.push({
          testId: row.id,
          fromLane: previous.lane,
          from: pct(previous.startMs + previous.durationMs),
          toLane: attempt.lane,
          to: left
        })
      }
    })
  }

  const ticks = [0, 1, 2, 3, 4].map((step) => ({
    at: step * 25,
    label: formatDuration((spanMs * step) / 4)
  }))
  return { lanes: blocks.length > 0 ? Math.max(summary.lanes, 1) : 0, spanMs, blocks, links, ticks }
}

const firstStart = (row: SummaryRow) => row.attempts[0]?.startMs ?? 0

/** The failure after `current` in the order they ran, wrapping round; null without failures. */
export function nextFailure(rows: SummaryRow[], current: string | null): string | null {
  const failures = rows
    .filter((row) => row.outcome === 'failed')
    .sort((x, y) => firstStart(x) - firstStart(y))
  if (failures.length === 0) return null
  const index = failures.findIndex((row) => row.id === current)
  return failures[(index + 1) % failures.length].id
}
