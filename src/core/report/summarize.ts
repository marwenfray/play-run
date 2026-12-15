import type { Attempt, Outcome, ReportSummary, ReportTest, RunReport, TimelineAttempt } from '../../shared/report'

/** How an attempt is shown: failed tries stay failed, the last one takes the test's outcome. */
function shownAs(attempt: Attempt, test: ReportTest): Outcome {
  if (attempt.status === 'skipped') return 'skipped'
  if (attempt.status === 'failed') return 'failed'
  // A pass of a test that was expected to fail is still a failure.
  return test.outcome === 'failed' ? 'failed' : test.outcome === 'flaky' ? 'flaky' : 'passed'
}

function place(attempt: Attempt & { lane: number }, test: ReportTest, runStart: number): TimelineAttempt {
  const started = attempt.startedAt === null ? NaN : Date.parse(attempt.startedAt)
  const offset = Number.isFinite(started) && Number.isFinite(runStart) ? started - runStart : 0
  return {
    startMs: Math.max(0, offset),
    durationMs: attempt.durationMs,
    lane: attempt.lane,
    outcome: shownAs(attempt, test)
  }
}

/** Boils a run down to what the Run view shows. */
export function summarize(report: RunReport): ReportSummary {
  const runStart = Date.parse(report.startedAt)
  const rows = report.tests.map((test) => ({
    id: test.id,
    title: test.titlePath.join(' › '),
    file: test.file,
    line: test.line,
    project: test.project,
    outcome: test.outcome,
    durationMs: test.durationMs,
    retries: test.retries,
    error: test.error,
    // A test that never reached a worker has nowhere to sit on the timeline; its row stays.
    attempts: test.attempts
      .filter((attempt): attempt is Attempt & { lane: number } => attempt.lane !== null)
      .map((attempt) => place(attempt, test, runStart))
  }))
  const lanes = rows.reduce(
    (most, row) => row.attempts.reduce((m, a) => Math.max(m, a.lane + 1), most),
    report.tests.length > 0 ? 1 : 0
  )
  return {
    total: report.tests.length,
    counts: { ...report.counts },
    elapsedMs: report.durationMs,
    testTimeMs: report.tests.reduce((sum, test) => sum + test.durationMs, 0),
    lanes,
    rows
  }
}
