import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { wrapHandler } from '../../src/main/ipc/handle'
import { PlayRunError } from '../../src/shared/errors'
import {
  idSchema,
  listTestsSchema,
  presetSaveSchema,
  runStartSchema,
  settingsUpdateSchema
} from '../../src/shared/schemas'
import { DEFAULT_SETTINGS } from '../../src/shared/types'

const event = {} as never
const trusted = () => true

describe('wrapHandler', () => {
  it('returns data for a valid request', async () => {
    const handler = wrapHandler(z.string(), trusted, async (s) => s.toUpperCase())
    expect(await handler(event, 'a')).toEqual({ ok: true, data: 'A' })
  })

  it('rejects an untrusted sender without calling the function', async () => {
    const fn = vi.fn()
    const result = await wrapHandler(z.string(), () => false, fn)(event, 'a')
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(fn).not.toHaveBeenCalled()
  })

  it('rejects a bad payload', async () => {
    const fn = vi.fn()
    const result = await wrapHandler(z.string(), trusted, fn)(event, 42)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(fn).not.toHaveBeenCalled()
  })

  it('maps PlayRunError to its code and others to UNEXPECTED', async () => {
    const known = wrapHandler(z.undefined(), trusted, async () => {
      throw new PlayRunError('NOT_FOUND', 'gone')
    })
    const unknown = wrapHandler(z.undefined(), trusted, async () => {
      throw new Error('boom')
    })
    expect(await known(event, undefined)).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'gone' }
    })
    expect(await unknown(event, undefined)).toEqual({
      ok: false,
      error: { code: 'UNEXPECTED', message: 'boom' }
    })
  })
})

describe('request schemas', () => {
  const options = DEFAULT_SETTINGS
  const valid = (patch: object) =>
    runStartSchema.safeParse({ workspaceId: 'abc', settings: { ...options, ...patch } }).success

  it('limits run options', () => {
    expect(valid({})).toBe(true)
    expect(valid({ workers: 64 })).toBe(true)
    expect(valid({ workers: 0 })).toBe(false)
    expect(valid({ workers: 65 })).toBe(false)
    expect(valid({ workers: 1.5 })).toBe(false)
    expect(valid({ projects: Array(51).fill('x') })).toBe(false)
    expect(valid({ grep: 'x'.repeat(501) })).toBe(false)
  })

  it('validates environment requests', () => {
    const target = { envFile: null, baseUrl: null, browser: null }
    expect(listTestsSchema.safeParse({ id: 'a', target }).success).toBe(true)
    expect(
      listTestsSchema.safeParse({ id: 'a', target: { ...target, baseUrl: 'file:///x' } }).success
    ).toBe(false)
    expect(
      settingsUpdateSchema.safeParse({ workspaceId: 'a', patch: { baseUrlVar: 'PATH' } }).success
    ).toBe(false)
    expect(
      presetSaveSchema.safeParse({ workspaceId: 'a', name: ' ', settings: DEFAULT_SETTINGS }).success
    ).toBe(false)
  })

  it('requires an id', () => {
    expect(idSchema.safeParse({ id: '' }).success).toBe(false)
  })
})
