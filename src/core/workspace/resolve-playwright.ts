import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { PlayRunError } from '../../shared/errors'

/** Finds the project's own Playwright CLI, including hoisted monorepo installs. */
export async function resolvePlaywright(
  rootPath: string
): Promise<{ cliPath: string; version: string }> {
  let dir = resolve(rootPath)
  for (;;) {
    const packageDir = join(dir, 'node_modules', '@playwright', 'test')
    const manifest = await readFile(join(packageDir, 'package.json'), 'utf8').catch(() => null)
    if (manifest !== null) {
      const { version } = JSON.parse(manifest) as { version: string }
      assertSupported(version)
      return { cliPath: join(packageDir, 'cli.js'), version }
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new PlayRunError(
    'PLAYWRIGHT_NOT_INSTALLED',
    '@playwright/test is not installed in this project. Run "npm install" in the folder, then open it again.'
  )
}

function assertSupported(version: string): void {
  const [major = 0, minor = 0] = version.split('.').map(Number)
  if (major > 1 || (major === 1 && minor >= 40)) return
  throw new PlayRunError(
    'PLAYWRIGHT_NOT_INSTALLED',
    `Play Run needs @playwright/test 1.40 or later; this project has ${version}.`
  )
}
