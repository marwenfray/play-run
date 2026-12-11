import type { ReportSummary, RunReport } from '../../shared/report'

/** Boils a run down to what the Results Summary shows. */
export function summarize(report: RunReport): ReportSummary {
  return {
    total: report.tests.length,
    counts: { ...report.counts },
    elapsedMs: report.durationMs,
    testTimeMs: report.tests.reduce((sum, test) => sum + test.durationMs, 0),
    rows: report.tests.map((test) => ({
      id: test.id,
      title: test.titlePath.join(' › '),
      file: test.file,
      project: test.project,
      outcome: test.outcome,
      durationMs: test.durationMs
    }))
  }
}
