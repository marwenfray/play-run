import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createWorkspaceRegistry } from '../../src/core/config/workspace-registry'

let tmp: string
let store: string
beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'playrun-reg-'))
  store = join(tmp, 'data', 'workspaces.json')
  // One hoisted install serves every project folder below.
  const pkg = join(tmp, 'node_modules', '@playwright', 'test')
  await mkdir(pkg, { recursive: true })
  await writeFile(join(pkg, 'package.json'), '{"version":"1.65.0"}')
})
afterEach(async () => {
  await rm(tmp, { recursive: true, force: true })
})

async function project(name: string) {
  const root = join(tmp, name)
  await mkdir(root, { recursive: true })
  await writeFile(join(root, 'playwright.config.ts'), '')
  return root
}

describe('workspace registry', () => {
  it('describes an opened folder and starts untrusted', async () => {
    const root = await project('a')
    const workspace = await createWorkspaceRegistry(store).open(root)
    expect(workspace).toMatchObject({ name: 'a', trusted: false, playwrightVersion: '1.65.0' })
    expect(workspace.configPath).toBe(join(workspace.rootPath, 'playwright.config.ts'))
    expect(workspace.id).toMatch(/^[0-9a-f]{16}$/)
  })

  it('rejects a folder without a config', async () => {
    await expect(createWorkspaceRegistry(store).open(tmp)).rejects.toMatchObject({
      code: 'CONFIG_NOT_FOUND'
    })
  })

  it('persists recents and trust across instances', async () => {
    const first = createWorkspaceRegistry(store)
    const { id } = await first.open(await project('a'))
    await first.trust(id)
    const second = createWorkspaceRegistry(store)
    expect((await second.listRecent()).map((r) => r.id)).toEqual([id])
    expect((await second.openById(id)).trusted).toBe(true)
  })

  it('moves a reopened folder to the front without duplicating it', async () => {
    const registry = createWorkspaceRegistry(store)
    const a = await project('a')
    await registry.open(a)
    await registry.open(await project('b'))
    await registry.open(a)
    expect((await registry.listRecent()).map((r) => r.name)).toEqual(['a', 'b'])
  })

  it('keeps at most 10', async () => {
    const registry = createWorkspaceRegistry(store)
    for (let i = 0; i < 12; i++) await registry.open(await project(`p${i}`))
    const recent = await registry.listRecent()
    expect(recent).toHaveLength(10)
    expect(recent[0]?.name).toBe('p11')
  })

  it('does not lose entries when folders are opened at once', async () => {
    const registry = createWorkspaceRegistry(store)
    const roots = await Promise.all(['a', 'b', 'c'].map(project))
    await Promise.all(roots.map((root) => registry.open(root)))
    expect(await registry.listRecent()).toHaveLength(3)
  })

  it('recovers from a corrupt file', async () => {
    await mkdir(join(tmp, 'data'))
    await writeFile(store, '{oops')
    expect(await createWorkspaceRegistry(store).listRecent()).toEqual([])
    expect(existsSync(`${store}.bak`)).toBe(true)
  })

  it('rejects openById for a deleted folder or unknown id', async () => {
    const registry = createWorkspaceRegistry(store)
    const root = await project('a')
    const { id } = await registry.open(root)
    await rm(root, { recursive: true })
    await expect(registry.openById(id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(registry.get('nope')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
