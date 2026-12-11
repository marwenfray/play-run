import { describe, expect, it } from 'vitest'
import { summarize } from '../../src/core/report/summarize'
import type { Outcome, ReportTest, RunReport } from '../../src/shared/report'

function test(id: string, outcome: Outcome, durationMs: number, titlePath = ['a', 'b']): ReportTest {
  return {
    id,
    titlePath,
    project: 'alpha',
    file: 'tests/x.spec.ts',
    line: 3,
    outcome,
    durationMs,
    retries: 0,
    error: null,
    steps: [],
    attachments: []
  }
}

function report(tests: ReportTest[], durationMs: number): RunReport {
  const counts: Record<Outcome, number> = { passed: 0, failed: 0, flaky: 0, skipped: 0 }
  for (const t of tests) counts[t.outcome]++
  return { startedAt: '2026-12-11T10:00:00Z', durationMs, counts, errors: [], tests }
}

describe('summarize', () => {
  it('keeps the elapsed time apart from the time the tests added up to', () => {
    // Two workers: 4 s and 3 s of test time, 4.5 s on the clock.
    const summary = summarize(report([test('1', 'passed', 4000), test('2', 'passed', 3000)], 4500))
    expect(summary.elapsedMs).toBe(4500)
    expect(summary.testTimeMs).toBe(7000)
  })

  it('counts every outcome and the total', () => {
    const summary = summarize(
      report(
        [test('1', 'passed', 1), test('2', 'failed', 1), test('3', 'flaky', 1), test('4', 'skipped', 0)],
        10
      )
    )
    expect(summary.total).toBe(4)
    expect(summary.counts).toEqual({ passed: 1, failed: 1, flaky: 1, skipped: 1 })
  })

  it('lists one row per test, in run order, with the title joined', () => {
    const summary = summarize(
      report([test('1', 'failed', 20, ['Login', 'rejects a bad password']), test('2', 'passed', 10)], 30)
    )
    expect(summary.rows.map((row) => row.id)).toEqual(['1', '2'])
    expect(summary.rows[0]).toEqual({
      id: '1',
      title: 'Login › rejects a bad password',
      file: 'tests/x.spec.ts',
      project: 'alpha',
      outcome: 'failed',
      durationMs: 20
    })
  })

  it('handles a run with no tests', () => {
    const summary = summarize(report([], 0))
    expect(summary).toMatchObject({ total: 0, elapsedMs: 0, testTimeMs: 0, rows: [] })
  })
})
