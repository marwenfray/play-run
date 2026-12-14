import type { Outcome, SummaryRow } from '../../../../shared/report'

// A failure anywhere matters more than a pass somewhere else.
const RANK: Record<Outcome, number> = { skipped: 0, passed: 1, flaky: 2, failed: 3 }
const worse = (a: Outcome | undefined, b: Outcome): Outcome => (a && RANK[a] >= RANK[b] ? a : b)
const norm = (file: string) => file.replaceAll('\\', '/')

/** The last run's results, looked up by file or by test, for the test list. */
export function resultsByTarget(rows: SummaryRow[]) {
  const files = new Map<string, Outcome>()
  const tests = new Map<string, Outcome>()
  for (const row of rows) {
    const file = norm(row.file)
    files.set(file, worse(files.get(file), row.outcome))
    const key = `${file}:${row.line}`
    tests.set(key, worse(tests.get(key), row.outcome))
  }
  return {
    file: (file: string) => files.get(norm(file)) ?? null,
    test: (file: string, line: number) => tests.get(`${norm(file)}:${line}`) ?? null
  }
}

export type TreeResults = ReturnType<typeof resultsByTarget>
