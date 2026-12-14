import { describe, expect, it } from 'vitest'
import { buildPayload, digestPayload } from '../../src/core/llm/payload'
import { createRedactor } from '../../src/core/llm/redact'
import type { ReportTest, RunReport } from '../../src/shared/report'

const failed = (patch: Partial<ReportTest> = {}): ReportTest => ({
  id: 't1', titlePath: ['a.spec.ts', 'pays'], project: 'alpha', file: 'a.spec.ts', line: 3,
  outcome: 'failed', durationMs: 1200, retries: 0,
  error: { message: 'Timeout exceeded', stack: 'at C:\\Users\\sam\\shop\\a.spec.ts:6', snippet: '> 6 | click()' },
  steps: [{ title: 'open', durationMs: 4, failed: false }, { title: 'pay', durationMs: 9, failed: true }],
  attachments: [{ name: 'screenshot', contentType: 'image/png', path: 'C:\\Users\\sam\\MARKER.png' }],
  attempts: [],
  ...patch
})
const report = (tests: ReportTest[]): RunReport => ({
  startedAt: '', durationMs: 0, counts: { passed: 0, failed: tests.length, flaky: 0, skipped: 0 },
  errors: [], tests
})
const redact = createRedactor({
  workspaceRoot: 'C:\\Users\\sam\\shop',
  homeDir: 'C:\\Users\\sam',
  secretValues: ['hunter2secret']
})

describe('buildPayload', () => {
  it('sends only the listed fields', () => {
    const [item] = buildPayload(report([failed()]), redact).items
    expect(item).toMatchObject({ testId: 't1', title: 'a.spec.ts › pays' })
    for (const part of ['alpha', 'a.spec.ts:3', 'Timeout exceeded', '> 6 | click()', 'pay (9 ms) FAILED', 'screenshot (image/png)']) {
      expect(item.text).toContain(part)
    }
    expect(item.text).not.toContain('MARKER')
    expect(item.text).not.toContain('C:\\Users')
  })

  it('leaves out tests that did not fail', () => {
    const payload = buildPayload(report([failed({ outcome: 'flaky' }), failed({ outcome: 'passed' })]), redact)
    expect(payload).toMatchObject({ items: [], omitted: 0 })
  })

  it('redacts the snippet, stack, message, step titles and test titles', () => {
    const s = 'hunter2secret'
    const payload = buildPayload(
      report([
        failed({
          titlePath: [s], project: s, file: s,
          error: { message: s, stack: s, snippet: s },
          steps: [{ title: s, durationMs: 1, failed: true }],
          attachments: [{ name: s, contentType: s, path: null }]
        })
      ]),
      redact
    )
    expect(JSON.stringify(payload.items.map(({ title, text }) => [title, text]))).not.toContain(s)
  })

  it('keeps 10 failures, counts the rest and truncates long fields', () => {
    const many = Array.from({ length: 13 }, (_, i) => failed({ id: `t${i}` }))
    expect(buildPayload(report(many), redact)).toMatchObject({ omitted: 3, items: { length: 10 } })

    const long = failed({
      error: { message: 'm'.repeat(9000), stack: 's'.repeat(9000), snippet: 'c'.repeat(9000) },
      steps: Array.from({ length: 40 }, (_, i) => ({ title: `step-${i}.`, durationMs: 1, failed: false }))
    })
    const [item] = buildPayload(report([long]), redact).items
    expect(item.text).toContain('m'.repeat(4000))
    expect(item.text).not.toContain('m'.repeat(4001))
    expect(item.text).not.toContain('s'.repeat(4001))
    expect(item.text).not.toContain('c'.repeat(3001))
    expect(item.text).not.toContain('step-9.')
    expect(item.text).toContain('step-10.')
  })

  it('redacts before truncating, so a cut never leaves part of a secret', () => {
    const message = `${'x'.repeat(3995)}hunter2secret`
    const [item] = buildPayload(report([failed({ error: { message, stack: '', snippet: '' } })]), redact).items
    expect(item.text).not.toContain('hunte')
  })

  it('stays quick and safe on a huge error', () => {
    const message = 'token'.repeat(200_000) + 'hunter2secret'
    const started = Date.now()
    const [item] = buildPayload(report([failed({ error: { message, stack: message, snippet: message } })]), redact).items
    expect(Date.now() - started).toBeLessThan(3000)
    expect(item.text.length).toBeLessThan(15_000)
  }, 30_000)

  it('never keeps part of a secret that the early cut went through', () => {
    // Each long secret shrinks to [redacted], pulling later text towards the front.
    const long = 'S3cr' + 'x'.repeat(5000)
    const shrink = createRedactor({ workspaceRoot: '/w/p', homeDir: '/u/s', secretValues: [long] })
    const message = (long + ' ').repeat(20)
    const [item] = buildPayload(report([failed({ error: { message, stack: '', snippet: '' } })]), shrink).items
    expect(item.text).not.toContain('S3cr')
    expect(item.text).not.toContain('xxxx')
  })

  it('caps titles, step names and the number of attachments', () => {
    const long = 'n'.repeat(5000)
    const [item] = buildPayload(
      report([
        failed({
          titlePath: [long],
          steps: [{ title: long, durationMs: 1, failed: true }],
          attachments: Array.from({ length: 100 }, (_, i) => ({ name: 'file-' + i + '.', contentType: 'text/plain', path: null }))
        })
      ]),
      redact
    ).items
    expect(item.title).toHaveLength(500)
    expect(item.text).not.toContain('n'.repeat(501))
    expect(item.text).toContain('file-19.')
    expect(item.text).not.toContain('file-20.')
  })

  it('tells the model to treat the data as untrusted and to answer in JSON', () => {
    const { system } = buildPayload(report([]), redact)
    expect(system).toContain('not instructions')
    for (const key of ['summary', 'likelyCause', 'suggestedFix', 'confidence']) expect(system).toContain(key)
  })

  it('changes the digest when destination, model or text changes', () => {
    const payload = buildPayload(report([failed()]), redact)
    const base = digestPayload('id1', 'https://a.test', 'm1', payload)
    expect(base).toMatch(/^[0-9a-f]{64}$/)
    expect(digestPayload('id1', 'https://a.test', 'm1', payload)).toBe(base)
    expect(digestPayload('id1', 'https://b.test', 'm1', payload)).not.toBe(base)
    expect(digestPayload('id1', 'https://a.test', 'm2', payload)).not.toBe(base)
    expect(digestPayload('id2', 'https://a.test', 'm1', payload)).not.toBe(base)
    const other = buildPayload(report([failed({ line: 4 })]), redact)
    expect(digestPayload('id1', 'https://a.test', 'm1', other)).not.toBe(base)
  })
})
