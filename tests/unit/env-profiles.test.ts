import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listEnvProfiles, readEnvProfile } from '../../src/core/config/env-profiles'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'playrun-env-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const file = (name: string, text = '') => writeFile(join(root, name), text)
const unavailable = { code: 'ENV_FILE_UNAVAILABLE' }

describe('env profiles', () => {
  it('lists env files, .env first, without examples or folders', async () => {
    for (const name of ['.env.staging', '.env', '.env.prod', '.env.example', '.env.sample',
      '.env.local.template', 'env', '.environment']) await file(name)
    await mkdir(join(root, '.env.d'))
    expect(await listEnvProfiles(root)).toEqual(['.env', '.env.prod', '.env.staging'])
  })

  it('parses BOM, CRLF, quotes, # and multiline values', async () => {
    await file('.env', '\uFEFFA=1\r\nB="x # y"\r\nC=\'two\r\nlines\'\r\n# comment\r\nexport D=4\r\n')
    expect(await readEnvProfile(root, '.env')).toEqual({ A: '1', B: 'x # y', C: 'two\nlines', D: '4' })
  })

  it('rejects a missing file by name', async () => {
    await expect(readEnvProfile(root, '.env.qa')).rejects.toMatchObject({
      ...unavailable,
      message: expect.stringContaining('.env.qa')
    })
  })

  it('rejects names that leave the folder or are not env files', async () => {
    await file('package.json', '{}')
    await mkdir(join(root, 'sub'))
    await file(join('sub', '.env'), 'A=1')
    for (const name of ['../.env', 'sub/.env', 'package.json']) {
      await expect(readEnvProfile(root, name)).rejects.toMatchObject(unavailable)
    }
  })

  it('rejects a file over 1 MiB', async () => {
    await file('.env', `A=${'x'.repeat(1024 * 1024)}`)
    await expect(readEnvProfile(root, '.env')).rejects.toMatchObject(unavailable)
  })
})
