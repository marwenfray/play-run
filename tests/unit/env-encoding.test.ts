import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readEnvProfile } from '../../src/core/config/env-profiles'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'playrun-enc-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const read = async (content: Buffer | string) => {
  await writeFile(join(root, '.env'), content)
  return readEnvProfile(root, '.env')
}
const utf16le = Buffer.from('\uFEFFA=1\r\nB=café\r\n', 'utf16le')

describe('env file encodings', () => {
  it('reads UTF-16 little endian, as Windows PowerShell writes it', async () => {
    expect(await read(utf16le)).toEqual({ A: '1', B: 'café' })
  })

  it('reads UTF-16 big endian', async () => {
    expect(await read(Buffer.from(utf16le).swap16())).toEqual({ A: '1', B: 'café' })
  })

  it('refuses null bytes without ever quoting a value', async () => {
    for (const text of ['TOKEN=sec\0ret-value\n', 'sec\0ret-value=1\n']) {
      const error: Error = await read(text).then(
        () => {
          throw new Error('accepted')
        },
        (e) => e
      )
      expect(error).toMatchObject({ code: 'ENV_FILE_UNAVAILABLE' })
      expect(error.message).toContain('.env')
      expect(error.message).not.toContain('ret-value')
    }
  })
})
