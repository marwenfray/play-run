import { join } from 'node:path'
import type { RunOptions, RunTarget } from '../../shared/types'
import { setEnv } from './set-env'

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Playwright reads a bare argument as a regular expression for the test file's path, and
 * "file:line" as one test in it. Both are built here from text that is escaped, so a name
 * can neither widen the match nor look like a flag (it always starts with a separator).
 */
export function toFileFilter(target: RunTarget): string {
  const path = target.file
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .map(escapeRegExp)
    .join('[\\\\/]')
  return `[\\\\/]${path}$${target.line === null ? '' : `:${target.line}`}`
}

export function buildTestCommand(input: {
  cliPath: string
  configPath: string
  runDir: string
  options: RunOptions
  /** Tests picked in the tree. Empty runs everything. */
  targets?: RunTarget[]
  baseEnv: NodeJS.ProcessEnv
  columns?: number
}): { args: string[]; env: NodeJS.ProcessEnv } {
  const { cliPath, configPath, runDir, options, targets = [], baseEnv, columns = 100 } = input

  // `--flag=value` keeps values that start with "-" from being read as flags.
  const args = [
    cliPath,
    'test',
    `--config=${configPath}`,
    '--reporter=list,json,html',
    `--output=${join(runDir, 'artifacts')}`,
    ...options.projects.map((project) => `--project=${project}`)
  ]
  if (options.workers !== null) args.push(`--workers=${options.workers}`)
  if (options.mode === 'headed') args.push('--headed')
  if (options.mode === 'ui') args.push('--ui')
  if (options.grep) args.push(`--grep=${options.grep}`)
  if (options.grepInvert) args.push(`--grep-invert=${options.grepInvert}`)
  if (options.browser && options.projects.length === 0) args.push(`--browser=${options.browser}`)
  // Last, because they are positional.
  args.push(...targets.map(toFileFilter))

  const results = join(runDir, 'results.json')
  const env: NodeJS.ProcessEnv = { ...baseEnv }
  const reporterEnv = {
    FORCE_COLOR: '1',
    PLAYWRIGHT_FORCE_TTY: String(columns),
    // Older Playwright reads _NAME, newer reads _FILE.
    PLAYWRIGHT_JSON_OUTPUT_NAME: results,
    PLAYWRIGHT_JSON_OUTPUT_FILE: results,
    PLAYWRIGHT_HTML_OUTPUT_DIR: join(runDir, 'html'),
    PLAYWRIGHT_HTML_OPEN: 'never',
    // Older names, still needed so old releases neither write into the project nor
    // serve the report and wait.
    PLAYWRIGHT_HTML_REPORT: join(runDir, 'html'),
    PW_TEST_HTML_REPORT_OPEN: 'never'
  }
  for (const [name, value] of Object.entries(reporterEnv)) setEnv(env, name, value)
  setEnv(env, 'NO_COLOR', undefined)
  setEnv(env, 'ELECTRON_RUN_AS_NODE', undefined)

  return { args, env }
}
