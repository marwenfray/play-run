import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { collectSecretValues, createRedactor } from '../../src/core/llm/redact'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'playrun-redact-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const collect = (envFile: string | null = null, systemEnv: NodeJS.ProcessEnv = {}) =>
  collectSecretValues({ meta: { workspaceRoot: root, envFile }, systemEnv })
const redactor = (secretValues: string[] = []) =>
  createRedactor({ workspaceRoot: 'C:\\work\\shop', homeDir: 'C:\\Users\\sam', secretValues })

describe('collectSecretValues', () => {
  it('replaces env values from every profile, including one not used by the run', async () => {
    await writeFile(join(root, '.env'), 'A=from-default\n')
    await writeFile(join(root, '.env.prod'), 'B=from-prod\n')
    expect((await collect('.env')).sort()).toEqual(['from-default', 'from-prod'])
  })

  it('replaces secret-looking system variables but keeps ordinary ones', async () => {
    const values = await collect(null, {
      GITHUB_TOKEN: 'tok-value', DB_PASSWORD: 'pw-value', MY_APIKEY: 'key-value',
      SESSION_COOKIE: 'cookie-value', HOME: '/home/sam', LANG: 'en_US'
    })
    expect(values.sort()).toEqual(['cookie-value', 'key-value', 'pw-value', 'tok-value'])
  })

  it('leaves short and boolean values alone', async () => {
    await writeFile(join(root, '.env'), 'A=abc\nB=true\nC=false\nD=null\nE=undefined\nF=abcd\n')
    expect(await collect()).toEqual(['abcd'])
  })

  it('refuses when the env file of the run is gone', async () => {
    await expect(collect('.env.qa')).rejects.toMatchObject({
      code: 'REDACTION_UNAVAILABLE',
      message: expect.stringContaining('.env.qa')
    })
  })

  it('refuses when a profile cannot be read, without quoting it', async () => {
    await writeFile(join(root, '.env'), 'A=zebra\u0000value\n')
    await expect(collect()).rejects.toMatchObject({
      code: 'REDACTION_UNAVAILABLE',
      message: expect.not.stringContaining('zebra')
    })
  })
})

describe('createRedactor', () => {
  it('replaces literal values, longest first, also URL-encoded and line by line', () => {
    const redact = redactor(['hunter2', 'hunter2-long', 'p@ss word', 'first-line-x\nsecond-line-x'])
    expect(redact('a hunter2-long b hunter2 c')).toBe('a [redacted] b [redacted] c')
    expect(redact('?q=p%40ss%20word')).not.toContain('p%40ss')
    expect(redact('only second-line-x here')).toBe('only [redacted] here')
  })

  it.each([
    ['a private key', '-----BEGIN RSA PRIVATE KEY-----\nMIIEabc\n-----END RSA PRIVATE KEY-----', 'MIIEabc'],
    ['a bearer token', 'Authorization: Bearer abc.def-123456', 'abc.def'],
    ['basic credentials', 'Basic dXNlcjpwYXNzd29yZA==', 'dXNlcjpw'],
    ['a JWT', 'got eyJhbGciOi.eyJzdWIiOiIx.SflKxwRJSM', 'SflKxwRJSM'],
    ['an API key', 'key sk-proj-abcdef123456', 'abcdef123456'],
    ['a GitHub token', 'ghp_abcdefgh12345678', 'abcdefgh'],
    ['an AWS key id', 'AKIAABCDEFGHIJKLMNOP', 'ABCDEFGHIJ'],
    ['a Slack token', 'xoxb-1234567890-abc', '1234567890'],
    ['URL credentials', 'postgres://admin:s3cretpw@db/x', 's3cretpw'],
    ['an assignment', 'token=abc123', 'abc123'],
    ['a quoted property', `{ "password": "open sesame" }`, 'sesame'],
    ['a comparison', `if (apiKey === 'zz-99-yy') {}`, 'zz-99-yy'],
    ['an email address', 'login as sam.doe+qa@example.co.uk now', 'sam.doe']
  ])('redacts %s', (_name, input, secret) => {
    const result = redactor()(input)
    expect(result).not.toContain(secret)
    expect(result).toMatch(/\[(redacted|email)\]/)
  })

  it('keeps ordinary test code readable', () => {
    const code = "await page.getByRole('button', { name: 'Pay now' }).click()"
    expect(redactor()(code)).toBe(code)
    expect(redactor()('token=abc123')).toBe('token=[redacted]')
  })

  it('replaces the project and home folders in both slash styles', () => {
    const redact = redactor()
    expect(redact('at C:\\work\\shop\\tests\\a.ts:1')).toBe('at .\\tests\\a.ts:1')
    expect(redact('file:///c:/Work/Shop/a.ts')).toBe('file:///./a.ts')
    expect(redact('"C:\\\\work\\\\shop\\\\a.ts"')).toBe('".\\\\a.ts"')
    expect(redact('C:\\Users\\sam\\AppData\\x.js')).toBe('~\\AppData\\x.js')
    expect(redact('C:\\work\\shopping\\a.ts')).not.toContain('C:')
    expect(redact('at D:\\ci agents\\build\\lib.js:2')).toBe('at …\\lib.js:2')
    expect(redact('/home/alex/proj/a.ts')).toBe('~/proj/a.ts')
    expect(redact('see https://example.com/a/b')).toBe('see https://example.com/a/b')
  })
})

// How Playwright and its matchers actually print a value.
describe('createRedactor on printed forms', () => {
  const token = 'f3a9c1e07b5d4a28960fbc13de4457aa90c2b6e1d8f34a7c5e9b0d1f2a3c4b5d'
  const quoted = String.raw`pa"ss\word99`
  const redact = redactor([token, quoted, 'hunter2secret', 'two words here', "it's-secret-9"])
  const bs = String.fromCharCode(92)

  it('replaces a value escaped by a matcher or by JSON', () => {
    const printed = `Expected: ${JSON.stringify(quoted)}`
    expect(redact(printed)).toBe('Expected: "[redacted]"')
    expect(redact(`getByText('it${bs}'s-secret-9')`)).toBe("getByText('[redacted]')")
  })

  it('replaces a value that Playwright cut short with an ellipsis', () => {
    const line = `<code data-testid="api-token">${token.slice(0, 49)}…</code>`
    expect(redact(line)).toBe('<code data-testid="api-token">[redacted]…</code>')
    expect(redact(`<p>Your key is ${token.slice(0, 20)}…</p>`)).toBe('<p>Your key is [redacted]…</p>')
    expect(redact(`${token.slice(0, 12)}… and ${token.slice(0, 30)}…`)).toBe(
      '[redacted]… and [redacted]…'
    )
  })

  it('leaves ordinary ellipses alone', () => {
    expect(redact('Waiting… for the page to load…')).toBe('Waiting… for the page to load…')
  })

  it('replaces a value whatever its case', () => {
    expect(redact('Received: "HUNTER2SECRET"')).toBe('Received: "[redacted]"')
  })

  it('replaces a form-encoded value', () => {
    expect(redact('body=two+words+here&a=1')).toBe('body=[redacted]&a=1')
  })
})

describe('createRedactor speed', () => {
  it.each([
    ['one long word', 'a'.repeat(100_000)],
    ['repeated secret-like names', 'token'.repeat(20_000)],
    ['dotted runs', 'a.'.repeat(50_000)],
    ['near-JWTs', 'eyJ-'.repeat(25_000)],
    ['near-keys', '-----BEGIN '.repeat(9000)],
    ['near-emails', 'a+'.repeat(50_000)],
    ['many ellipses', '…'.repeat(50_000)]
  ])('stays quick on %s', (_name, text) => {
    const redact = redactor(['some-secret-value'])
    const started = Date.now()
    redact(text)
    expect(Date.now() - started).toBeLessThan(2000)
  }, 20_000)
})
