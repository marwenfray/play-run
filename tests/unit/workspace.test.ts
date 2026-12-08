import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { detectConfigs } from '../../src/core/workspace/detect-config'
import { resolvePlaywright } from '../../src/core/workspace/resolve-playwright'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'playrun-ws-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

async function fakeInstall(dir: string, version: string) {
  const pkg = join(dir, 'node_modules', '@playwright', 'test')
  await mkdir(pkg, { recursive: true })
  await writeFile(join(pkg, 'package.json'), JSON.stringify({ version }))
  await writeFile(join(pkg, 'cli.js'), '')
}

describe('detectConfigs', () => {
  it('orders ts before js', async () => {
    await writeFile(join(root, 'playwright.config.js'), '')
    await writeFile(join(root, 'playwright.config.ts'), '')
    expect(await detectConfigs(root)).toEqual([
      join(root, 'playwright.config.ts'),
      join(root, 'playwright.config.js')
    ])
  })

  it('returns [] without a config', async () => {
    expect(await detectConfigs(root)).toEqual([])
  })
})

describe('resolvePlaywright', () => {
  it('finds a hoisted install in a parent folder', async () => {
    await fakeInstall(root, '1.50.0')
    const nested = join(root, 'packages', 'e2e')
    await mkdir(nested, { recursive: true })
    expect(await resolvePlaywright(nested)).toEqual({
      cliPath: join(root, 'node_modules', '@playwright', 'test', 'cli.js'),
      version: '1.50.0'
    })
  })

  it('explains a missing install', async () => {
    await expect(resolvePlaywright(root)).rejects.toMatchObject({
      code: 'PLAYWRIGHT_NOT_INSTALLED',
      message: expect.stringContaining('npm install')
    })
  })

  it('rejects a Playwright older than 1.40', async () => {
    await fakeInstall(root, '1.39.0')
    await expect(resolvePlaywright(root)).rejects.toMatchObject({
      code: 'PLAYWRIGHT_NOT_INSTALLED',
      message: expect.stringContaining('1.40')
    })
  })
})
