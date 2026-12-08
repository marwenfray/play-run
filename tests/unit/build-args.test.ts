import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildTestCommand } from '../../src/core/runner/build-args'
import type { RunOptions } from '../../src/shared/types'

const none: RunOptions = { projects: [], workers: null, headed: false, grep: null, grepInvert: null, browser: null }
const base = { cliPath: 'cli.js', configPath: 'c.ts', runDir: 'r', baseEnv: {} }

describe('buildTestCommand', () => {
  it('builds the full argument list', () => {
    const { args, env } = buildTestCommand({
      ...base,
      options: { ...none, projects: ['chromium', 'web kit'], workers: 2, headed: true, grep: '@smoke' },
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
})
