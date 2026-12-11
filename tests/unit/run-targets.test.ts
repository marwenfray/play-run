import { describe, expect, it } from 'vitest'
import { runStartSchema } from '../../src/shared/schemas'
import { DEFAULT_SETTINGS } from '../../src/shared/types'

const start = (targets?: unknown) =>
  runStartSchema.safeParse({ workspaceId: 'w', settings: DEFAULT_SETTINGS, targets })

describe('run:start targets', () => {
  it('defaults to none, so older callers still work', () => {
    const parsed = runStartSchema.parse({ workspaceId: 'w', settings: DEFAULT_SETTINGS })
    expect(parsed.targets).toEqual([])
  })

  it('accepts a file and a test at a line', () => {
    expect(start([{ file: 'a/b.spec.ts', line: null }, { file: 'a/b.spec.ts', line: 7 }]).success).toBe(true)
  })

  it.each([
    ['an empty file name', [{ file: '', line: null }]],
    ['a line of zero', [{ file: 'a.spec.ts', line: 0 }]],
    ['a fractional line', [{ file: 'a.spec.ts', line: 1.5 }]],
    ['a line given as text', [{ file: 'a.spec.ts', line: '3' }]],
    ['a very long file name', [{ file: 'a'.repeat(501), line: null }]],
    ['too many targets', Array.from({ length: 501 }, () => ({ file: 'a.spec.ts', line: null }))],
    ['something that is not a list', { file: 'a.spec.ts', line: null }]
  ])('rejects %s', (_name, targets) => {
    expect(start(targets).success).toBe(false)
  })
})
