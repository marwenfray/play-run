import { describe, expect, it } from 'vitest'
import { resultsByTarget } from '../../src/renderer/src/features/workspace/tree-results'
import type { Outcome, SummaryRow } from '../../src/shared/report'

const row = (file: string, line: number, outcome: Outcome, project = 'alpha'): SummaryRow => ({
  id: `${file}:${line}:${project}`,
  title: file,
  file,
  line,
  project,
  outcome,
  durationMs: 1,
  retries: 0,
  error: null,
  attempts: []
})

describe('resultsByTarget', () => {
  const results = resultsByTarget([
    row('tests/a.spec.ts', 3, 'passed', 'alpha'),
    row('tests/a.spec.ts', 3, 'failed', 'beta'),
    row('tests/a.spec.ts', 9, 'flaky'),
    row('tests\\b.spec.ts', 1, 'skipped')
  ])

  it('gives each test the worst result across projects', () => {
    expect(results.test('tests/a.spec.ts', 3)).toBe('failed')
    expect(results.test('tests/a.spec.ts', 9)).toBe('flaky')
  })

  it('gives each file the worst result of its tests', () => {
    expect(results.file('tests/a.spec.ts')).toBe('failed')
    expect(results.file('tests/b.spec.ts')).toBe('skipped')
  })

  it('matches files whichever way the slashes go, and knows nothing of other files', () => {
    expect(results.file('tests\\a.spec.ts')).toBe('failed')
    expect(results.file('tests/c.spec.ts')).toBeNull()
    expect(results.test('tests/a.spec.ts', 4)).toBeNull()
  })
})
