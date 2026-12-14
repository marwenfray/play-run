import { describe, expect, it } from 'vitest'
import {
  formatDuration,
  layoutTimeline,
  nextFailure
} from '../../src/renderer/src/features/run/timeline-layout'
import type { ReportSummary, SummaryRow, TimelineAttempt } from '../../src/shared/report'

function row(id: string, outcome: SummaryRow['outcome'], attempts: TimelineAttempt[]): SummaryRow {
  return {
    id,
    title: `${id}.spec.ts › ${id}`,
    file: `${id}.spec.ts`,
    line: 1,
    project: 'alpha',
    outcome,
    durationMs: attempts.at(-1)?.durationMs ?? 0,
    retries: Math.max(0, attempts.length - 1),
    error: null,
    attempts
  }
}

function summary(rows: SummaryRow[], elapsedMs: number, lanes = 1): ReportSummary {
  return {
    total: rows.length,
    counts: { passed: 0, failed: 0, flaky: 0, skipped: 0 },
    elapsedMs,
    testTimeMs: 0,
    lanes,
    rows
  }
}

const a = (startMs: number, durationMs: number, lane = 0, outcome: TimelineAttempt['outcome'] = 'passed') => ({
  startMs,
  durationMs,
  lane,
  outcome
})

describe('layoutTimeline', () => {
  it('places each attempt as a share of the run, on its lane', () => {
    const t = layoutTimeline(summary([row('x', 'passed', [a(250, 500, 1)])], 1000, 2))
    expect(t.lanes).toBe(2)
    expect(t.blocks).toEqual([
      expect.objectContaining({ testId: 'x', attempt: 0, lane: 1, left: 25, width: 50, outcome: 'passed' })
    ])
  })

  it('stretches the scale to the last attempt when it ends after the reported time', () => {
    const t = layoutTimeline(summary([row('x', 'passed', [a(0, 2000)])], 1000))
    expect(t.spanMs).toBe(2000)
    expect(t.blocks[0].width).toBe(100)
  })

  it('keeps a very short test visible', () => {
    const t = layoutTimeline(summary([row('x', 'passed', [a(0, 1)])], 100_000))
    expect(t.blocks[0].width).toBeGreaterThanOrEqual(0.4)
  })

  it('links each retry to the attempt before it', () => {
    const t = layoutTimeline(
      summary([row('x', 'flaky', [a(0, 100, 0, 'failed'), a(300, 100, 1, 'flaky')])], 1000, 2)
    )
    expect(t.links).toEqual([{ testId: 'x', fromLane: 0, from: 10, toLane: 1, to: 30 }])
  })

  it('marks the axis at five even points', () => {
    const t = layoutTimeline(summary([row('x', 'passed', [a(0, 4000)])], 4000))
    expect(t.ticks.map((tick) => tick.label)).toEqual(['0 ms', '1.0 s', '2.0 s', '3.0 s', '4.0 s'])
  })

  it('draws nothing for a run with no attempts', () => {
    const t = layoutTimeline(summary([], 0, 0))
    expect(t).toMatchObject({ lanes: 0, blocks: [], links: [] })
  })
})

describe('nextFailure', () => {
  const rows = [
    row('late', 'failed', [a(900, 10)]),
    row('ok', 'passed', [a(0, 10)]),
    row('early', 'failed', [a(100, 10)])
  ]
  it('goes through the failures in the order they ran, and wraps round', () => {
    expect(nextFailure(rows, null)).toBe('early')
    expect(nextFailure(rows, 'early')).toBe('late')
    expect(nextFailure(rows, 'late')).toBe('early')
    expect(nextFailure(rows, 'ok')).toBe('early')
  })
  it('has nothing to go to without failures', () => {
    expect(nextFailure([rows[1]], null)).toBeNull()
  })
})

describe('formatDuration', () => {
  it('reads as ms, s or min', () => {
    expect([formatDuration(850), formatDuration(4200), formatDuration(90_000)]).toEqual([
      '850 ms',
      '4.2 s',
      '1.5 min'
    ])
  })
})
