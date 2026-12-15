import { describe, expect, it } from 'vitest'
import { summarize } from '../../src/core/report/summarize'
import type { Attempt, Outcome, ReportTest, RunReport } from '../../src/shared/report'

const START = '2026-12-11T10:00:00.000Z'
const at = (ms: number) => new Date(Date.parse(START) + ms).toISOString()

function test(
  id: string,
  outcome: Outcome,
  durationMs: number,
  titlePath = ['a', 'b'],
  attempts: Attempt[] = []
): ReportTest {
  return {
    id,
    titlePath,
    project: 'alpha',
    file: 'tests/x.spec.ts',
    line: 3,
    outcome,
    durationMs,
    retries: Math.max(0, attempts.length - 1),
    error: null,
    steps: [],
    attachments: [],
    attempts
  }
}

function report(tests: ReportTest[], durationMs: number): RunReport {
  const counts: Record<Outcome, number> = { passed: 0, failed: 0, flaky: 0, skipped: 0 }
  for (const t of tests) counts[t.outcome]++
  return { startedAt: START, durationMs, counts, errors: [], tests }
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
    expect(summary.rows[0]).toMatchObject({
      id: '1',
      title: 'Login › rejects a bad password',
      file: 'tests/x.spec.ts',
      line: 3,
      project: 'alpha',
      outcome: 'failed',
      durationMs: 20,
      retries: 0,
      error: null
    })
  })

  it('places each attempt on the timeline, in ms from the start of the run', () => {
    const summary = summarize(
      report(
        [
          test('1', 'passed', 400, ['a'], [{ startedAt: at(100), durationMs: 400, lane: 1, status: 'passed' }])
        ],
        1000
      )
    )
    expect(summary.rows[0].attempts).toEqual([{ startMs: 100, durationMs: 400, lane: 1, outcome: 'passed' }])
    expect(summary.lanes).toBe(2)
  })

  it('shows a flaky test as failed attempts followed by a flaky retry', () => {
    const summary = summarize(
      report(
        [
          test('1', 'flaky', 300, ['a'], [
            { startedAt: at(0), durationMs: 200, lane: 0, status: 'failed' },
            { startedAt: at(250), durationMs: 300, lane: 0, status: 'passed' }
          ])
        ],
        600
      )
    )
    expect(summary.rows[0].attempts.map((a) => a.outcome)).toEqual(['failed', 'flaky'])
  })

  it('shows a passing attempt of a test that was expected to fail as failed', () => {
    const summary = summarize(
      report(
        [test('1', 'failed', 10, ['a'], [{ startedAt: at(0), durationMs: 10, lane: 0, status: 'passed' }])],
        10
      )
    )
    expect(summary.rows[0].attempts[0].outcome).toBe('failed')
  })

  it('starts an attempt with no known start time at zero, never before the run', () => {
    const summary = summarize(
      report(
        [
          test('1', 'passed', 10, ['a'], [{ startedAt: null, durationMs: 10, lane: 0, status: 'passed' }]),
          test('2', 'passed', 10, ['b'], [{ startedAt: at(-500), durationMs: 10, lane: 0, status: 'passed' }])
        ],
        10
      )
    )
    expect(summary.rows.map((row) => row.attempts[0].startMs)).toEqual([0, 0])
  })

  it('leaves a test that never reached a worker off the timeline, but keeps its row', () => {
    const summary = summarize(
      report(
        [
          test('1', 'passed', 10, ['a'], [{ startedAt: at(0), durationMs: 10, lane: 1, status: 'passed' }]),
          test('2', 'skipped', 0, ['b'], [{ startedAt: at(5), durationMs: 0, lane: null, status: 'skipped' }])
        ],
        10
      )
    )
    expect(summary.rows.map((row) => row.attempts.length)).toEqual([1, 0])
    expect(summary.rows[1].outcome).toBe('skipped')
    expect(summary.lanes).toBe(2)
  })

  it('carries the error message and code frame for the detail pane', () => {
    const failing = test('1', 'failed', 10)
    failing.error = { message: 'boom', stack: 'at x', snippet: '> 1 | boom()' }
    expect(summarize(report([failing], 10)).rows[0].error).toEqual({
      message: 'boom',
      stack: 'at x',
      snippet: '> 1 | boom()'
    })
  })

  it('handles a run with no tests', () => {
    const summary = summarize(report([], 0))
    expect(summary).toMatchObject({ total: 0, elapsedMs: 0, testTimeMs: 0, rows: [], lanes: 0 })
  })
})
