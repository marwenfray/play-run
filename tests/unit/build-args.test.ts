import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildTestCommand } from '../../src/core/runner/build-args'
import type { RunOptions } from '../../src/shared/types'

const none: RunOptions = { projects: [], workers: null, mode: 'headless', grep: null, grepInvert: null, browser: null }
const base = { cliPath: 'cli.js', configPath: 'c.ts', runDir: 'r', baseEnv: {} }

describe('buildTestCommand', () => {
  it('adds --headed for headed mode, --ui for ui mode, and neither for headless', () => {
    const run = (mode: RunOptions['mode']) =>
      buildTestCommand({ ...base, options: { ...none, mode } }).args
    expect(run('headless')).not.toContain('--headed')
    expect(run('headless')).not.toContain('--ui')
    expect(run('headed')).toContain('--headed')
    expect(run('headed')).not.toContain('--ui')
    expect(run('ui')).toContain('--ui')
    expect(run('ui')).not.toContain('--headed')
  })

  it('builds the full argument list', () => {
    const { args, env } = buildTestCommand({
      ...base,
      options: { ...none, projects: ['chromium', 'web kit'], workers: 2, mode: 'headed', grep: '@smoke' },
      columns: 120
    })
    expect(args).toEqual([
      'cli.js', 'test', '--config=c.ts', '--reporter=list,json,html',
      `--output=${join('r', 'artifacts')}`, '--project=chromium', '--project=web kit',
      '--workers=2', '--headed', '--grep=@smoke'
    ])
    expect(env).toMatchObject({
      FORCE_COLOR: '1',
      PLAYWRIGHT_FORCE_TTY: '120',
      PLAYWRIGHT_JSON_OUTPUT_NAME: join('r', 'results.json'),
      PLAYWRIGHT_JSON_OUTPUT_FILE: join('r', 'results.json'),
      PLAYWRIGHT_HTML_OUTPUT_DIR: join('r', 'html'),
      PLAYWRIGHT_HTML_OPEN: 'never'
    })
  })

  it('also sets the HTML reporter names that older Playwright reads', () => {
    const { env } = buildTestCommand({ ...base, options: none })
    expect(env).toMatchObject({
      PLAYWRIGHT_HTML_REPORT: join('r', 'html'),
      PW_TEST_HTML_REPORT_OPEN: 'never'
    })
  })

  it('adds grep-invert and browser', () => {
    const { args } = buildTestCommand({
      ...base, options: { ...none, grepInvert: '@slow', browser: 'firefox' }
    })
    expect(args).toEqual(expect.arrayContaining(['--grep-invert=@slow', '--browser=firefox']))
  })

  it('omits the browser when projects are selected', () => {
    const { args } = buildTestCommand({
      ...base, options: { ...none, projects: ['a'], browser: 'webkit' }
    })
    expect(args.some((arg) => arg.startsWith('--browser'))).toBe(false)
  })

  it('omits unset options', () => {
    const { args, env } = buildTestCommand({ ...base, options: none })
    expect(args).toHaveLength(5)
    expect(env.PLAYWRIGHT_FORCE_TTY).toBe('100')
  })

  it('keeps hostile grep text literal', () => {
    const { args } = buildTestCommand({ ...base, options: { ...none, grep: '-x "a"|b' } })
    expect(args).toContain('--grep=-x "a"|b')
  })

  it('removes NO_COLOR', () => {
    const { env } = buildTestCommand({ ...base, options: none, baseEnv: { NO_COLOR: '1' } })
    expect(env.NO_COLOR).toBeUndefined()
  })

  it('removes ELECTRON_RUN_AS_NODE', () => {
    const { env } = buildTestCommand({
      ...base, options: none, baseEnv: { ELECTRON_RUN_AS_NODE: '1', KEEP: 'yes' }
    })
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined()
    expect(env.KEEP).toBe('yes')
  })

  describe('selected tests', () => {
    const filters = (targets: { file: string; line: number | null }[]) =>
      buildTestCommand({ ...base, options: none, targets }).args.slice(5)

    it('adds nothing when nothing is selected', () => {
      expect(buildTestCommand({ ...base, options: none, targets: [] }).args).toHaveLength(5)
      expect(buildTestCommand({ ...base, options: none }).args).toHaveLength(5)
    })

    it('turns a file into a filter that matches that file name only', () => {
      const [filter] = filters([{ file: 'tests/pass.spec.ts', line: null }])
      const matches = (path: string) => new RegExp(filter, 'i').test(path)
      expect(matches('C:\\repo\\tests\\pass.spec.ts')).toBe(true)
      expect(matches('/repo/tests/pass.spec.ts')).toBe(true)
      expect(matches('/repo/tests/bypass.spec.ts')).toBe(false)
      expect(matches('/repo/tests/pass-spec-ts')).toBe(false)
    })

    it('adds the line for a single test', () => {
      const [filter] = filters([{ file: 'a/b.spec.ts', line: 12 }])
      expect(filter.endsWith(':12')).toBe(true)
    })

    it('passes one filter per target, in order', () => {
      const result = filters([
        { file: 'a.spec.ts', line: null },
        { file: 'b.spec.ts', line: 3 }
      ])
      expect(result).toHaveLength(2)
      expect(result[1].endsWith(':3')).toBe(true)
    })

    it('keeps regular-expression characters in a name literal, and never starts like a flag', () => {
      const [filter] = filters([{ file: '--weird (1)+[x].spec.ts', line: null }])
      expect(filter.startsWith('-')).toBe(false)
      expect(new RegExp(filter, 'i').test('/r/--weird (1)+[x].spec.ts')).toBe(true)
      expect(new RegExp(filter, 'i').test('/r/--weird 1x.spec.ts')).toBe(false)
    })
  })
})
