import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadScreenshots } from '../../src/core/report/load-screenshots'
import { renderReport } from '../../src/core/report/render-report'
import type { ReportTest, RunReport, StoredAnalysis } from '../../src/shared/report'

const test = (patch: Partial<ReportTest> = {}): ReportTest => ({
  id: 't1', titlePath: ['a.spec.ts', 'pays'], project: 'alpha', file: 'a.spec.ts', line: 3,
  outcome: 'failed', durationMs: 1200, retries: 0,
  error: { message: 'Timeout 1000ms exceeded', stack: 'at a.spec.ts:6', snippet: '> 6 | click()' },
  steps: [{ title: 'pay', durationMs: 1000, failed: true }], attachments: [], attempts: [], ...patch
})
const report = (tests: ReportTest[], patch: Partial<RunReport> = {}): RunReport => ({
  startedAt: '2026-12-08T10:00:00.000Z', durationMs: 5000,
  counts: { passed: 1, failed: 1, flaky: 0, skipped: 0 }, errors: [], tests, ...patch
})
const explained: StoredAnalysis = {
  error: null,
  model: 'claude-opus-5-5',
  explanation: {
    summary: 'The Pay button never appeared.',
    likelyCause: 'The label is Buy.',
    suggestedFix: "Use getByRole('button', { name: 'Buy' })",
    confidence: 'high'
  }
}
const render = (value: RunReport, analyses: Record<string, StoredAnalysis> = {}) =>
  renderReport(value, { analyses, screenshots: {} })

describe('renderReport', () => {
  it('shows hostile text as text', () => {
    const bad = '<script>alert(1)</script><img src=x onerror=alert(1)>"\''
    const html = renderReport(
      report(
        [
          test({
            titlePath: [bad], project: bad, file: bad,
            error: { message: bad, stack: bad, snippet: bad },
            steps: [{ title: bad, durationMs: 1, failed: true }]
          }),
          test({ id: 't2' })
        ],
        { errors: [bad] }
      ),
      {
        analyses: {
          t1: {
            error: null,
            model: bad,
            explanation: { summary: bad, likelyCause: bad, suggestedFix: bad, confidence: 'low' }
          },
          t2: { explanation: null, model: null, error: bad }
        },
        screenshots: {}
      }
    )
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain("default-src 'none'")
  })

  it('lists failures first with explanation and suggested fix', () => {
    const html = render(
      report([test({ id: 'ok', titlePath: ['works fine'], outcome: 'passed', error: null }), test()]),
      { t1: explained }
    )
    expect(html.indexOf('pays')).toBeLessThan(html.indexOf('works fine'))
    expect(html).toContain('The Pay button never appeared.')
    expect(html).toContain('Suggested fix')
    expect(html).toContain('claude-opus-5-5')
    expect(html).toContain('may be wrong')
    expect(html.indexOf('The Pay button')).toBeLessThan(html.indexOf('Timeout 1000ms'))
  })

  it('shows the reason when an explanation failed, and keeps the raw error', () => {
    const html = render(report([test()]), { t1: { explanation: null, model: null, error: 'The server was unreachable.' } })
    expect(html).toContain('The server was unreachable.')
    expect(html).toContain('Timeout 1000ms exceeded')
  })

  it('shows the old answer with the error under it', () => {
    const html = render(report([test()]), {
      t1: { ...explained, error: 'The server was unreachable.' }
    })
    expect(html).toContain('The Pay button never appeared.')
    expect(html).toMatch(/<p class="failed">Last attempt failed: The server was unreachable\.<\/p>/)
    expect(html.indexOf('The Pay button')).toBeLessThan(html.indexOf('Last attempt failed'))
    expect(html).not.toContain('No explanation')
  })

  it('marks each test, so the app can keep the reading position', () => {
    expect(render(report([test({ id: 'a"b' })]))).toContain('data-test="a&quot;b"')
  })

  it('is complete with no analyses at all', () => {
    const html = render(report([test()]))
    expect(html).toContain('1 failed')
    expect(html).toContain('1 passed')
    expect(html).toContain('Timeout 1000ms exceeded')
    expect(html).toContain('pay')
    expect(html).not.toContain('Suggested fix')
  })
})

describe('loadScreenshots', () => {
  let base: string
  let runDir: string
  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'playrun-shots-'))
    runDir = join(base, 'run')
    await mkdir(join(runDir, 'artifacts'), { recursive: true })
  })
  afterEach(async () => {
    await rm(base, { recursive: true, force: true })
  })
  const shot = (path: string, contentType = 'image/png') => ({ name: 'screenshot', contentType, path })

  it('embeds only png/jpeg files inside the run folder, up to 2 MB each and 20 in total', async () => {
    const inside = join(runDir, 'artifacts', 'a.png')
    const big = join(runDir, 'artifacts', 'big.png')
    const outside = join(base, 'outside.png')
    await writeFile(inside, 'png-bytes')
    await writeFile(big, Buffer.alloc(2 * 1024 * 1024 + 1))
    await writeFile(outside, 'private')

    const found = await loadScreenshots(
      report([
        test({
          attachments: [
            shot(inside),
            shot(big),
            shot(outside),
            shot(join(runDir, '..', 'outside.png')),
            shot(join(runDir, 'artifacts', 'missing.png')),
            shot(inside, 'image/svg+xml')
          ]
        })
      ]),
      runDir
    )
    expect(found).toEqual({ t1: [`data:image/png;base64,${Buffer.from('png-bytes').toString('base64')}`] })

    const many = report(
      Array.from({ length: 25 }, (_, i) => test({ id: `t${i}`, attachments: [shot(inside)] }))
    )
    expect(Object.values(await loadScreenshots(many, runDir)).flat()).toHaveLength(20)
  })
})
