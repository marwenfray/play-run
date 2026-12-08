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

  const text = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  return parseEnv(text) as Record<string, string>
}
