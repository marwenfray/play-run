import { stat } from 'node:fs/promises'
import { join } from 'node:path'

const EXTENSIONS = ['ts', 'js', 'mts', 'mjs', 'cts', 'cjs']

/** Playwright config files in the folder, most preferred first. */
export async function detectConfigs(rootPath: string): Promise<string[]> {
  const found: string[] = []
  for (const extension of EXTENSIONS) {
    const candidate = join(rootPath, `playwright.config.${extension}`)
    const info = await stat(candidate).catch(() => null)
    if (info?.isFile()) found.push(candidate)
  }
  return found
}
