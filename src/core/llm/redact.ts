import { PlayRunError } from '../../shared/errors'
import type { RunMeta } from '../../shared/report'
import { listEnvProfiles, readEnvProfile } from '../config/env-profiles'

const SECRET_NAME = /TOKEN|SECRET|PASSW|API_?KEY|PRIVATE|CREDENTIAL|COOKIE|AUTH/i
const MIN_LENGTH = 4
const ORDINARY = new Set(['true', 'false', 'null', 'undefined'])
const REDACTED = '[redacted]'

const worthRedacting = (value: string) => value.length >= MIN_LENGTH && !ORDINARY.has(value)

/** Every value that must not leave the machine. Fails rather than returning a partial list. */
export async function collectSecretValues(input: {
  meta: RunMeta
  systemEnv: NodeJS.ProcessEnv
}): Promise<string[]> {
  const { workspaceRoot, envFile } = input.meta
  const unavailable = (reason: string) =>
    new PlayRunError(
      'REDACTION_UNAVAILABLE',
      `Nothing was sent, because secrets could not be removed: ${reason}`
    )

  const values = new Set<string>()
  try {
    const profiles = await listEnvProfiles(workspaceRoot)
    if (envFile && !profiles.includes(envFile)) {
      throw unavailable(`the env file "${envFile}" used by this run is gone.`)
    }
    for (const name of profiles) {
      Object.values(await readEnvProfile(workspaceRoot, name)).forEach((value) => values.add(value))
    }
  } catch (error) {
    if (error instanceof PlayRunError) {
      throw error.code === 'REDACTION_UNAVAILABLE' ? error : unavailable(error.message)
    }
    throw unavailable('the project folder could not be read.')
  }
  for (const [name, value] of Object.entries(input.systemEnv)) {
    if (value && SECRET_NAME.test(name)) values.add(value)
  }
  return [...values].filter(worthRedacting)
}

const NAMED = String.raw`["']?[\w.-]*(?:token|secret|passw|api[_-]?key|private|credential|cookie|auth)[\w.-]*["']?`

const PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, REDACTED],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${REDACTED}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, REDACTED],
  [/\b(?:sk-[\w-]{8,}|ghp_\w{8,}|github_pat_\w{8,}|AKIA[0-9A-Z]{12,}|xox[a-z]-[\w-]{8,})/g, REDACTED],
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@'"]+:[^\s/@'"]+@/gi, `$1${REDACTED}@`],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]']
]

// name = value, name: value, name === value; quotes around the value are kept.
const ASSIGNMENT = new RegExp(
  String.raw`(${NAMED}\s*(?:!==?|={1,3}|:)\s*)(?:(["'\x60])(?:(?!\2)[^\\\n]|\\.)*\2|[^\s,;&'"\x60)}\]]+)`,
  'gi'
)

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Matches a folder in either slash style, including doubled backslashes. */
function folderPattern(folder: string): RegExp | null {
  const parts = folder.split(/[\\/]+/).filter(Boolean)
  // A drive or filesystem root would replace far too much.
  if (parts.length < 2) return null
  const windows = /^[a-z]:$/i.test(parts[0])
  const body = parts.map(escapeRegExp).join(String.raw`[\\/]+`)
  return new RegExp(`${windows ? '' : '/'}${body}(?![\\w-])`, windows ? 'gi' : 'g')
}

export function createRedactor(input: {
  workspaceRoot: string
  homeDir: string
  secretValues: string[]
}): (text: string) => string {
  const literals = new Set<string>()
  for (const value of input.secretValues) {
    for (const part of [value, ...value.split('\n').map((line) => line.trim())]) {
      if (!worthRedacting(part)) continue
      literals.add(part)
      literals.add(encodeURIComponent(Buffer.from(part, 'utf8').toString('utf8')))
    }
  }
  const ordered = [...literals].sort((a, b) => b.length - a.length)
  const folders = [
    [folderPattern(input.workspaceRoot), '.'],
    [folderPattern(input.homeDir), '~']
  ] as const

  return (text) => {
    let result = ordered.reduce((acc, value) => acc.replaceAll(value, REDACTED), text)
    for (const [pattern, replacement] of PATTERNS) result = result.replace(pattern, replacement)
    result = result.replace(ASSIGNMENT, (_match, name: string, quote: string | undefined) =>
      quote ? `${name}${quote}${REDACTED}${quote}` : `${name}${REDACTED}`
    )
    for (const [pattern, replacement] of folders) {
      if (pattern) result = result.replace(pattern, replacement)
    }
    return (
      result
        // Any other absolute path keeps only its file name.
        .replace(/\b[a-z]:[\\/]+(?:[^\\/\n:'"]+[\\/]+)+/gi, (path) => `…${path.at(-1)}`)
        .replace(/(?<![\w.])\/(?:home|Users)\/[^/\s'":]+/g, '~')
    )
  }
}
