import { readFileSync } from 'node:fs'
import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseResults } from '../../src/core/report/parse-results'
import { readRun } from '../../src/core/report/read-run'

const sample = () => JSON.parse(readFileSync('tests/unit/results.sample.json', 'utf8'))
const byTitle = (title: string) =>
  parseResults(sample()).tests.find((test) => test.titlePath.at(-1) === title)!

describe('parseResults', () => {
  it('maps outcomes and counts', () => {
    expect(byTitle('pays').outcome).toBe('failed')
    expect(byTitle('wobbles').outcome).toBe('flaky')
    expect(byTitle('later').outcome).toBe('skipped')
    expect(byTitle('works').outcome).toBe('passed')
    expect(parseResults(sample()).counts).toEqual({ passed: 1, failed: 2, flaky: 1, skipped: 1 })
  })

  it('keeps the describe path in titlePath', () => {
    expect(byTitle('pays').titlePath).toEqual(['a.spec.ts', 'checkout', 'pays'])
    expect(byTitle('pays')).toMatchObject({ project: 'alpha', file: 'a.spec.ts', retries: 1 })
    expect(byTitle('pays').id).toMatch(/^[0-9a-f-]+:alpha$/)
  })

  it('takes error, steps and attachments from the last attempt, without ANSI codes', () => {
    const failed = byTitle('pays')
    expect(failed.error?.message).toContain('locator.click: Timeout')
    expect(failed.error?.stack).toContain('a.spec.ts')
    expect(failed.error?.snippet).toContain('Pay now')
    expect(failed.steps.map((step) => [step.title, step.failed])).toEqual([
      ['open cart', false],
      ['pay', true]
    ])
    expect(failed.attachments.map((a) => a.name)).toContain('screenshot')
    expect(JSON.stringify(parseResults(sample()))).not.toContain('\\u001b')
  })

  it('says each thing once: no code frame in the message, no message in the stack', () => {
    const { error } = byTitle('pays')
    expect(error!.message).not.toContain('^')
    expect(error!.stack).not.toContain('locator.click: Timeout')
    expect(error!.stack.startsWith('at ')).toBe(true)
  })

  it('lists every soft failure, and leaves the code to those messages', () => {
    const json = sample()
    const result = json.suites[0].suites[0].specs[0].tests[0].results.at(-1)
    result.errors = [{ message: 'first soft failure' }, { message: 'second soft failure' }]
    const { error } = parseResults(json).tests.find((t) => t.titlePath.at(-1) === 'pays')!
    expect(error!.message).toBe(['first soft failure', 'second soft failure'].join(String.fromCharCode(10, 10)))
    expect(error!.snippet).toBe('')
  })

  it('explains a test that was expected to fail but passed', () => {
    expect(byTitle('known bug')).toMatchObject({
      outcome: 'failed',
      error: { message: 'Expected to fail, but passed.' }
    })
  })

  it('keeps every attempt with its start, worker lane and status', () => {
    expect(byTitle('pays').attempts).toEqual([
      { startedAt: '2026-12-08T18:10:33.621Z', durationMs: expect.any(Number), lane: 0, status: 'failed' },
      { startedAt: '2026-12-08T18:10:37.173Z', durationMs: expect.any(Number), lane: 0, status: 'failed' }
    ])
    expect(byTitle('wobbles').attempts.map((a) => a.status)).toEqual(['failed', 'passed'])
    expect(byTitle('later').attempts.map((a) => a.status)).toEqual(['skipped'])
  })

  it('reads a missing start time or lane as unknown, not as an error', () => {
    const json = sample()
    const result = json.suites[0].suites[0].specs[0].tests[0].results[0]
    delete result.startTime
    delete result.parallelIndex
    const pays = parseResults(json).tests.find((t) => t.titlePath.at(-1) === 'pays')!
    expect(pays.attempts[0]).toMatchObject({ startedAt: null, lane: 0 })
  })

  it('reads a test that never reached a worker (lane -1, as for test.fixme) as having no lane', () => {
    const json = sample()
    json.suites[0].suites[0].specs[0].tests[0].results[0].parallelIndex = -1
    const pays = parseResults(json).tests.find((t) => t.titlePath.at(-1) === 'pays')!
    expect(pays.attempts[0].lane).toBeNull()
  })

  it('keeps top-level errors', () => {
    const json = { ...sample(), suites: [], errors: [{ message: '\u001b[31mbad config\u001b[39m' }] }
    expect(parseResults(json).errors).toEqual(['bad config'])
  })
})

describe('readRun', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'playrun-report-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })
  const meta = { workspaceRoot: 'C:\\proj' }
  const unavailable = { code: 'REPORT_UNAVAILABLE' }

  it('returns the report and how the run was made', async () => {
    await writeFile(join(dir, 'run.json'), JSON.stringify(meta))
    await writeFile(join(dir, 'results.json'), JSON.stringify(sample()))
    expect(await readRun(dir)).toMatchObject({ meta, report: { counts: { failed: 2 } } })
  })

  it('rejects missing, broken or over-50 MB results as REPORT_UNAVAILABLE', async () => {
    await writeFile(join(dir, 'run.json'), JSON.stringify(meta))
    await expect(readRun(dir)).rejects.toMatchObject(unavailable)
    await writeFile(join(dir, 'results.json'), '{ not json')
    await expect(readRun(dir)).rejects.toMatchObject(unavailable)
    await writeFile(join(dir, 'results.json'), '{"hello":1}')
    await expect(readRun(dir)).rejects.toMatchObject(unavailable)
    await truncate(join(dir, 'results.json'), 50 * 1024 * 1024 + 1)
    await expect(readRun(dir)).rejects.toMatchObject({ message: expect.stringContaining('50 MB') })
  })
})
