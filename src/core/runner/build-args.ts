import { join } from 'node:path'
import type { RunOptions } from '../../shared/types'

export function buildTestCommand(input: {
  cliPath: string
  configPath: string
  runDir: string
  options: RunOptions
  baseEnv: NodeJS.ProcessEnv
  columns?: number
}): { args: string[]; env: NodeJS.ProcessEnv } {
  const { cliPath, configPath, runDir, options, baseEnv, columns = 100 } = input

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
  if (options.headed) args.push('--headed')
  if (options.grep) args.push(`--grep=${options.grep}`)

  const results = join(runDir, 'results.json')
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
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
  delete env.NO_COLOR
  delete env.ELECTRON_RUN_AS_NODE

  return { args, env }
}
