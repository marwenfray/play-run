import { stripVTControlCharacters } from 'node:util'
import { z } from 'zod'
import { PlayRunError } from '../../shared/errors'
import type { Outcome, ReportTest, RunReport } from '../../shared/report'

// Only what the report uses; Playwright may add more.
const errorSchema = z.object({
  message: z.string().optional(),
  stack: z.string().optional(),
  snippet: z.string().optional(),
  value: z.string().optional()
})
const resultSchema = z.object({
  status: z.string().optional(),
  duration: z.number().default(0),
  retry: z.number().default(0),
  startTime: z.string().optional(),
  // -1 when the test never reached a worker, as for test.fixme.
  parallelIndex: z.number().int().min(-1).max(1000).default(0),
  error: errorSchema.optional(),
  errors: z.array(errorSchema).default([]),
  steps: z
    .array(
      z.object({
        title: z.string(),
        duration: z.number().default(0),
        error: z.unknown().optional()
      })
    )
    .default([]),
  attachments: z
    .array(z.object({ name: z.string(), contentType: z.string(), path: z.string().optional() }))
    .default([])
})
const specSchema = z.object({
  id: z.string(),
  title: z.string(),
  file: z.string().default(''),
  line: z.number().default(0),
  tests: z.array(
    z.object({
      projectName: z.string().default(''),
      status: z.string(),
      expectedStatus: z.string().default('passed'),
      results: z.array(resultSchema).default([])
    })
  )
})
type Suite = { title: string; specs?: z.infer<typeof specSchema>[]; suites?: Suite[] }
const suiteSchema: z.ZodType<Suite> = z.lazy(() =>
  z.object({
    title: z.string(),
    specs: z.array(specSchema).optional(),
    suites: z.array(suiteSchema).optional()
  })
)
const reportSchema = z.object({
  suites: z.array(suiteSchema),
  errors: z.array(errorSchema).default([]),
  stats: z.object({ startTime: z.string().default(''), duration: z.number().default(0) })
})

const OUTCOMES: Record<string, Outcome> = {
  expected: 'passed',
  unexpected: 'failed',
  flaky: 'flaky',
  skipped: 'skipped'
}

const clean = (text: string | undefined) => stripVTControlCharacters(text ?? '')

function toTest(
  spec: z.infer<typeof specSchema>,
  test: z.infer<typeof specSchema>['tests'][number],
  parents: string[]
): ReportTest {
  const last = test.results.at(-1)
  const outcome = OUTCOMES[test.status] ?? 'failed'
  const errors = last?.errors.length ? last.errors : last?.error ? [last.error] : []

  let error: ReportTest['error'] = null
  if (errors.length > 0) {
    // `error` is the first failure without its code frame; `errors` has all of them, with
    // frames. The latter is only needed when there are several (soft assertions).
    const several = errors.length > 1
    const first = last?.error ?? errors[0]
    const message = several
      ? clean(errors.map((e) => e.message ?? e.value ?? '').join('\n\n'))
      : clean(first.message ?? first.value ?? errors[0].message)
    const stack = clean(first.stack)
    const head = clean(first.message)
    error = {
      message,
      // The stack starts by repeating the message.
      stack: head && stack.startsWith(head) ? stack.slice(head.length).trim() : stack,
      snippet: several ? '' : clean(first.snippet)
    }
  } else if (outcome === 'failed') {
    const message =
      test.expectedStatus === 'failed'
        ? 'Expected to fail, but passed.'
        : `The test ended as "${last?.status ?? 'unknown'}" without an error message.`
    error = { message, stack: '', snippet: '' }
  }

  return {
    id: `${spec.id}:${test.projectName}`,
    titlePath: [...parents, spec.title],
    project: test.projectName,
    file: spec.file,
    line: spec.line,
    outcome,
    durationMs: last?.duration ?? 0,
    retries: last?.retry ?? 0,
    error,
    steps: (last?.steps ?? []).map((step) => ({
      title: clean(step.title),
      durationMs: step.duration,
      failed: step.error !== undefined
    })),
    attachments: (last?.attachments ?? []).map((attachment) => ({
      name: attachment.name,
      contentType: attachment.contentType,
      path: attachment.path ?? null
    })),
    attempts: test.results.map((result) => ({
      startedAt: result.startTime ?? null,
      durationMs: result.duration,
      lane: result.parallelIndex < 0 ? null : result.parallelIndex,
      status: result.status === 'passed' ? 'passed' : result.status === 'skipped' ? 'skipped' : 'failed'
    }))
  }
}

export function parseResults(json: unknown): RunReport {
  const parsed = reportSchema.safeParse(json)
  if (!parsed.success) {
    throw new PlayRunError('REPORT_UNAVAILABLE', "This run's results could not be read.")
  }
  const tests: ReportTest[] = []
  const walk = (suite: Suite, parents: string[]) => {
    const path = [...parents, suite.title]
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) tests.push(toTest(spec, test, path))
    }
    for (const child of suite.suites ?? []) walk(child, path)
  }
  for (const suite of parsed.data.suites) walk(suite, [])

  const counts: Record<Outcome, number> = { passed: 0, failed: 0, flaky: 0, skipped: 0 }
  for (const test of tests) counts[test.outcome] += 1

  return {
    startedAt: parsed.data.stats.startTime,
    durationMs: parsed.data.stats.duration,
    counts,
    errors: parsed.data.errors.map((error) => clean(error.message ?? error.value)),
    tests
  }
}
