import { readFile, realpath, stat } from 'node:fs/promises'
import { sep } from 'node:path'
import type { RunReport } from '../../shared/report'

const MAX_BYTES = 2 * 1024 * 1024
const MAX_IMAGES = 20
const TYPES = new Set(['image/png', 'image/jpeg'])

/** Failure screenshots as data URLs, by test id. */
export async function loadScreenshots(
  report: RunReport,
  runDir: string
): Promise<Record<string, string[]>> {
  const found: Record<string, string[]> = {}
  const root = await realpath(runDir)
  let count = 0

  for (const test of report.tests) {
    if (test.outcome !== 'failed') continue
    for (const { contentType, path } of test.attachments) {
      if (count >= MAX_IMAGES) return found
      if (!path || !TYPES.has(contentType)) continue
      // The path comes from the results file, so it must not reach outside the run.
      const real = await realpath(path).catch(() => null)
      if (!real?.startsWith(root + sep)) continue
      const info = await stat(real)
      if (!info.isFile() || info.size > MAX_BYTES) continue
      const data = (await readFile(real)).toString('base64')
      ;(found[test.id] ??= []).push(`data:${contentType};base64,${data}`)
      count += 1
    }
  }
  return found
}
