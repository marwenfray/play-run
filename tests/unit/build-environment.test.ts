import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildEnvironment } from '../../src/core/runner/build-environment'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'playrun-be-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const build = (
  envFile: string | null,
  baseUrl: string | null,
  systemEnv: NodeJS.ProcessEnv,
  baseUrlVar = 'BASE_URL'
) => buildEnvironment({ rootPath: root, environment: { envFile, baseUrl }, baseUrlVar, systemEnv })

describe('buildEnvironment', () => {
  it('layers system, env file, then base URL', async () => {
    await writeFile(join(root, '.env'), 'A=file\nBASE_URL=file\n')
    const env = await build('.env', 'http://x', { A: 'sys', B: 'sys', BASE_URL: 'sys' })
    expect(env).toEqual({ A: 'file', B: 'sys', BASE_URL: 'http://x' })
  })

  it('keeps the file value when the base URL is empty', async () => {
    await writeFile(join(root, '.env'), 'APP_URL=file\n')
    expect(await build('.env', null, {}, 'APP_URL')).toEqual({ APP_URL: 'file' })
  })

  it('does not modify the system environment', async () => {
    const system = { A: 'sys' }
    await build(null, 'http://x', system)
    expect(system).toEqual({ A: 'sys' })
  })

  it.runIf(process.platform === 'win32')(
    'replaces a differently-cased variable on Windows',
    async () => {
      await writeFile(join(root, '.env'), 'PATH=file\n')
      expect(await build('.env', null, { Path: 'sys' })).toEqual({ PATH: 'file' })
    }
  )
})
