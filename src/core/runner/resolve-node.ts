import { stat } from 'node:fs/promises'
import { delimiter, isAbsolute, join } from 'node:path'
import { PlayRunError } from '../../shared/errors'

/** Finds the user's own Node.js; Electron's bundled one must not run project code. */
export async function resolveNode(env: NodeJS.ProcessEnv): Promise<string> {
  const pathKey = Object.keys(env).find((key) => key.toUpperCase() === 'PATH')
  // Relative entries are skipped so a project folder can never supply "node".
  const dirs = (pathKey ? (env[pathKey] ?? '') : '').split(delimiter).filter(isAbsolute)
  // Apps launched from the desktop on macOS/Linux get a short PATH.
  if (process.platform !== 'win32') dirs.push('/usr/local/bin', '/opt/homebrew/bin')

  const name = process.platform === 'win32' ? 'node.exe' : 'node'
  for (const dir of dirs) {
    const candidate = join(dir, name)
    const info = await stat(candidate).catch(() => null)
    if (info?.isFile()) return candidate
  }
  throw new PlayRunError(
    'NODE_NOT_FOUND',
    'Node.js was not found on your PATH. Install Node.js, then restart Play Run.'
  )
}
