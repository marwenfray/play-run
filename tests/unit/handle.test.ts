import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { wrapHandler } from '../../src/main/ipc/handle'
import { PlayRunError } from '../../src/shared/errors'
import { idSchema, runStartSchema } from '../../src/shared/schemas'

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
  const options = { projects: [], workers: null, headed: false, grep: null, grepInvert: null, browser: null }
  const valid = (patch: object) =>
    runStartSchema.safeParse({ workspaceId: 'abc', options: { ...options, ...patch } }).success

  it('limits run options', () => {
    expect(valid({})).toBe(true)
    expect(valid({ workers: 64 })).toBe(true)
    expect(valid({ workers: 0 })).toBe(false)
    expect(valid({ workers: 65 })).toBe(false)
    expect(valid({ workers: 1.5 })).toBe(false)
    expect(valid({ projects: Array(51).fill('x') })).toBe(false)
    expect(valid({ grep: 'x'.repeat(501) })).toBe(false)
  })

  it('requires an id', () => {
    expect(idSchema.safeParse({ id: '' }).success).toBe(false)
  })
})
