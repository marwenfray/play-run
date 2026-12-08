import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { PlayRunError } from '../../shared/errors'
import type { RunMeta, RunReport } from '../../shared/report'
import { parseResults } from './parse-results'

const MAX_BYTES = 50 * 1024 * 1024
const metaSchema = z.object({ workspaceRoot: z.string(), envFile: z.string().nullable() })

export async function readRun(runDir: string): Promise<{ report: RunReport; meta: RunMeta }> {
  const unavailable = (message: string) => new PlayRunError('REPORT_UNAVAILABLE', message)
  const resultsFile = join(runDir, 'results.json')

  const info = await stat(resultsFile).catch(() => null)
  if (!info) throw unavailable('This run has no results. It may have been cancelled.')
  if (info.size > MAX_BYTES) {
    throw unavailable('The results are larger than 50 MB. Open the Playwright report instead.')
  }
  try {
    const meta = metaSchema.parse(JSON.parse(await readFile(join(runDir, 'run.json'), 'utf8')))
    return { report: parseResults(JSON.parse(await readFile(resultsFile, 'utf8'))), meta }
  } catch {
    throw unavailable("This run's results could not be read.")
  }
}
