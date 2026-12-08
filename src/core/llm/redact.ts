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

// Every repetition is bounded or anchored: this runs on long, untrusted text in the main
// process, where heavy backtracking would freeze the app.
const NAMED = String.raw`["']?(?<![\w.-])[\w.-]{0,60}(?:token|secret|passw|api[_-]?key|private|credential|cookie|auth)[\w.-]{0,60}["']?`

const PATTERNS: [RegExp, string][] = [
  [
    /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)/g,
    REDACTED
  ],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${REDACTED}`],
  [/(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]+/g, REDACTED],
  [/\b(?:sk-[\w-]{8,}|ghp_\w{8,}|github_pat_\w{8,}|AKIA[0-9A-Z]{12,}|xox[a-z]-[\w-]{8,})/g, REDACTED],
  [/\b([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s/@'"]{1,200}:[^\s/@'"]{1,200}@/gi, `$1${REDACTED}@`],
  [/(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g, '[email]']
]

// name = value, name: value, name === value; quotes around the value are kept.
const ASSIGNMENT = new RegExp(
  String.raw`(${NAMED}\s{0,10}(?:!==?|={1,3}|:)\s{0,10})(?:(["'\x60])(?:(?!\2)[^\\\n]|\\.)*\2|[^\s,;&'"\x60)}\]]+)`,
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

/** The ways a value gets printed: matcher and JSON escaping, selectors, URLs and forms. */
function printedForms(value: string): string[] {
  const encoded = encodeURIComponent(Buffer.from(value, 'utf8').toString('utf8'))
  return [
    value,
    JSON.stringify(value).slice(1, -1),
    value.replace(/\\/g, '\\\\').replace(/'/g, "\\'"),
    encoded,
    encoded.replaceAll('%20', '+')
  ]
}

// Playwright shortens long text, so the start of a secret can appear before an ellipsis.
const MIN_CUT = 8
const LOOK_BACK = 300

function removeCutValues(text: string, literals: string[]): string {
  let result = ''
  let copied = 0
  for (let end = text.indexOf('…'); end !== -1; end = text.indexOf('…', end + 1)) {
    const before = text.slice(Math.max(copied, end - LOOK_BACK), end).toLowerCase()
    let longest = 0
    for (const literal of literals) {
      const head = literal.slice(0, MIN_CUT)
      for (let at = before.indexOf(head); at !== -1; at = before.indexOf(head, at + 1)) {
        if (!literal.startsWith(before.slice(at))) continue
        longest = Math.max(longest, before.length - at)
        break
      }
    }
    if (longest === 0) continue
    result += text.slice(copied, end - longest) + REDACTED
    copied = end
  }
  return result + text.slice(copied)
}

export type Redactor = ((text: string) => string) & {
  /** How much of a text's end could be an unrecognised piece, if the text was cut. */
  margin: number
}

export function createRedactor(input: {
  workspaceRoot: string
  homeDir: string
  secretValues: string[]
}): Redactor {
  const literals = new Set<string>()
  for (const value of input.secretValues) {
    for (const part of [value, ...value.split('\n').map((line) => line.trim())]) {
      if (worthRedacting(part)) printedForms(part).forEach((form) => literals.add(form))
    }
  }
  const ordered = [...literals].sort((a, b) => b.length - a.length)
  // One pass, longest first, whatever the case the page or a matcher printed it in.
  const anyLiteral = ordered.length
    ? new RegExp(ordered.map(escapeRegExp).join('|'), 'gi')
    : null
  const cuttable = ordered.filter((l) => l.length > MIN_CUT).map((l) => l.toLowerCase())
  const folders = [
    [folderPattern(input.workspaceRoot), '.'],
    [folderPattern(input.homeDir), '~']
  ] as const

  const redact = (text: string) => {
    let result = removeCutValues(text, cuttable)
    if (anyLiteral) result = result.replace(anyLiteral, REDACTED)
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
  return Object.assign(redact, { margin: Math.max(200, ordered[0]?.length ?? 0) })
}
