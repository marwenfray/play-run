import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPresetStore } from '../../src/core/config/preset-store'
import { presetNameSchema, runSettingsSchema } from '../../src/shared/schemas'
import { DEFAULT_SETTINGS, type RunSettings } from '../../src/shared/types'

let tmp: string
let file: string
beforeEach(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'playrun-presets-'))
  file = join(tmp, 'presets.json')
})
afterEach(async () => {
  await rm(tmp, { recursive: true, force: true })
})

const staging: RunSettings = { ...DEFAULT_SETTINGS, mode: 'headed', workers: 4 }

describe('preset store', () => {
  it('starts with default settings and no presets', async () => {
    expect(await createPresetStore(file).get('w')).toEqual({
      current: DEFAULT_SETTINGS,
      presets: []
    })
  })

  it('persists across instances and keeps workspaces apart', async () => {
    const first = createPresetStore(file)
    await first.save('w', 'staging', staging)
    await first.update('w', { current: staging })
    const second = createPresetStore(file)
    expect(await second.get('w')).toMatchObject({
      current: staging,
      presets: [{ name: 'staging', settings: staging }]
    })
    expect((await second.get('other')).presets).toEqual([])
  })

  it('overwrites a preset with the same name in any case, keeping its id', async () => {
    const store = createPresetStore(file)
    const [first] = (await store.save('w', 'Staging', staging)).presets
    const after = await store.save('w', 'staging', DEFAULT_SETTINGS)
    expect(after.presets).toEqual([{ id: first!.id, name: 'staging', settings: DEFAULT_SETTINGS }])
  })

  it('deletes a preset', async () => {
    const store = createPresetStore(file)
    const [preset] = (await store.save('w', 'a', staging)).presets
    expect((await store.delete('w', preset!.id)).presets).toEqual([])
  })

  it('refuses the 51st preset but still overwrites', async () => {
    const store = createPresetStore(file)
    for (let i = 0; i < 50; i++) await store.save('w', `p${i}`, staging)
    await expect(store.save('w', 'one more', staging)).rejects.toMatchObject({
      code: 'PRESET_LIMIT'
    })
    await expect(store.save('w', 'p0', staging)).resolves.toBeDefined()
  })

  it('does not lose writes made at once', async () => {
    const store = createPresetStore(file)
    await Promise.all(['a', 'b', 'c'].map((name) => store.save('w', name, staging)))
    expect((await store.get('w')).presets).toHaveLength(3)
  })

  it('reads a file saved by an earlier version', async () => {
    const old = { projects: [], workers: null, headed: true, grep: null, grepInvert: null, browser: null, envFile: null, baseUrl: 'http://x.test' }
    await writeFile(file, JSON.stringify({ workspaces: { w: { baseUrlVar: 'BASE_URL', current: old, presets: [{ id: '1', name: 'old', settings: old }] } } }))
    const saved = await createPresetStore(file).get('w')
    expect(saved.current.mode).toBe('headed')
    expect(saved.presets).toMatchObject([{ name: 'old', settings: { mode: 'headed' } }])
    expect(saved).not.toHaveProperty('baseUrlVar')
  })

  it('recovers from a corrupt or hand-edited file', async () => {
    for (const text of ['{oops', '{"workspaces":{"w":{"presets":5}}}']) {
      await writeFile(file, text)
      expect((await createPresetStore(file).get('w')).presets).toEqual([])
      expect(existsSync(`${file}.bak`)).toBe(true)
    }
  })
})

describe('setting schemas', () => {
  const ok = (schema: { safeParse(v: unknown): { success: boolean } }, value: unknown) =>
    schema.safeParse(value).success

  it('refuses unknown modes and browsers', () => {
    expect(ok(runSettingsSchema, { ...DEFAULT_SETTINGS, mode: 'ui' })).toBe(true)
    expect(ok(runSettingsSchema, { ...DEFAULT_SETTINGS, mode: 'debug' })).toBe(false)
    expect(ok(runSettingsSchema, { ...DEFAULT_SETTINGS, browser: 'all' })).toBe(true)
    expect(ok(runSettingsSchema, { ...DEFAULT_SETTINGS, browser: 'ie' })).toBe(false)
  })

  it('refuses bad preset names', () => {
    expect(ok(presetNameSchema, 'staging')).toBe(true)
    expect(ok(presetNameSchema, '   ')).toBe(false)
    expect(ok(presetNameSchema, 'x'.repeat(61))).toBe(false)
  })

  it('upgrades settings saved before modes existed', () => {
    const old = { projects: ['a'], workers: 2, headed: true, grep: null, grepInvert: null, browser: null, envFile: '.env', baseUrl: 'http://x.test' }
    expect(runSettingsSchema.parse(old)).toEqual({
      projects: ['a'], workers: 2, mode: 'headed', grep: null, grepInvert: null, browser: null
    })
    expect(runSettingsSchema.parse({ ...old, headed: false }).mode).toBe('headless')
  })
})
