import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { PlayRunError } from '../../shared/errors'

const MAX_BYTES = 1024 * 1024
const NAME = /^\.env(\..+)?$/
const NOT_A_PROFILE = /\.(example|sample|template)$/i

/** Names of the env files in the workspace root, `.env` first. */
export async function listEnvProfiles(rootPath: string): Promise<string[]> {
  const names: string[] = []
  for (const name of await readdir(rootPath)) {
    if (!NAME.test(name) || NOT_A_PROFILE.test(name)) continue
    // stat follows links, which some setups use to share an env file.
    const info = await stat(join(rootPath, name)).catch(() => null)
    if (info?.isFile()) names.push(name)
  }
  // ".env" is a prefix of every other name, so plain sorting puts it first.
  return names.sort()
}

export async function readEnvProfile(
  rootPath: string,
  name: string
): Promise<Record<string, string>> {
  const unavailable = (reason: string) =>
    new PlayRunError('ENV_FILE_UNAVAILABLE', `The env file "${name}" ${reason}.`)

  // Only listed names are readable, so a name can never reach outside the folder.
  if (!(await listEnvProfiles(rootPath)).includes(name)) {
    throw unavailable('was not found in the project folder')
  }
  const path = join(rootPath, name)
  if ((await stat(path)).size > MAX_BYTES) throw unavailable('is larger than 1 MiB')

  const text = decode(await readFile(path)).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const values = parseEnv(text) as Record<string, string>
  // Node's own error for a null byte quotes the value, which must not reach the screen.
  if (Object.entries(values).some((pair) => pair.join('').includes('\0'))) {
    throw unavailable('contains null bytes. Save it as UTF-8')
  }
  return values
}

/** UTF-8, or UTF-16 with a byte order mark (the Windows PowerShell 5.1 default). */
function decode(content: Buffer): string {
  if (content[0] === 0xff && content[1] === 0xfe) return content.toString('utf16le')
  if (content[0] === 0xfe && content[1] === 0xff) {
    // An odd trailing byte cannot be swapped, so it is dropped.
    return content.subarray(0, content.length & ~1).swap16().toString('utf16le')
  }
  return content.toString('utf8')
}
