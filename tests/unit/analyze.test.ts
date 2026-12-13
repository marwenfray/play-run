import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { analyzeRun, readAnalyses } from '../../src/core/llm/analyze'
import type { Provider } from '../../src/core/llm/provider'
import { ProviderError } from '../../src/core/llm/provider-error'
import type { Payload } from '../../src/shared/report'

let runDir: string
beforeEach(async () => {
  runDir = await mkdtemp(join(tmpdir(), 'playrun-analyze-'))
})
afterEach(async () => {
  await rm(runDir, { recursive: true, force: true })
})

const payload: Payload = {
  system: 'sys',
  items: ['a', 'b', 'c'].map((id) => ({ testId: id, title: id, text: `text ${id}` })),
  omitted: 0
}
const answer = { summary: 's', likelyCause: 'c', suggestedFix: 'f', confidence: 'low' as const }
const good = async () => ({ explanation: answer, model: 'm' })

function provider(explain: (user: string) => ReturnType<Provider['explain']>) {
  const spy = vi.fn(async (_system: string, user: string) => explain(user))
  return { spy, value: { explain: spy, test: async () => {} } as Provider }
}
const run = (value: Provider, signal = new AbortController().signal, onProgress = vi.fn()) =>
  analyzeRun({ runDir, payload, provider: value, signal, onProgress })

describe('analyzeRun', () => {
  it('asks once per failure and caches the answers', async () => {
    const { value, spy } = provider(good)
    const onProgress = vi.fn()
    expect(await run(value, undefined, onProgress)).toEqual({ error: null })
    expect(spy.mock.calls.map((c) => c[1])).toEqual(['text a', 'text b', 'text c'])
    expect(onProgress.mock.calls).toEqual([[0, 3], [1, 3], [2, 3], [3, 3]])
    expect((await readAnalyses(runDir)).b).toEqual({ explanation: answer, model: 'm', error: null })
  })

  // The caller decides what to send; analyzeRun explains every item it is given.
  it('explains items that already have an answer', async () => {
    await run(provider(good).value)
    const again = provider(good)
    await analyzeRun({
      runDir,
      payload: { ...payload, items: [payload.items[1]] },
      provider: again.value,
      signal: new AbortController().signal,
      onProgress: vi.fn()
    })
    expect(again.spy.mock.calls.map((c) => c[1])).toEqual(['text b'])
  })

  it('keeps the previous explanation when a new attempt fails', async () => {
    await run(provider(good).value)
    await run(provider(async () => {
      throw new ProviderError('declined', false)
    }).value)
    expect((await readAnalyses(runDir)).b).toEqual({ explanation: answer, model: 'm', error: 'declined' })
  })

  it('a new answer clears the error', async () => {
    await run(provider(async () => {
      throw new ProviderError('declined', false)
    }).value)
    await run(provider(good).value)
    expect((await readAnalyses(runDir)).a).toEqual({ explanation: answer, model: 'm', error: null })
  })

  it('reads analyses in the old shape', async () => {
    await writeFile(
      join(runDir, 'analysis.json'),
      JSON.stringify({
        a: { ok: true, explanation: answer, model: 'old' },
        b: { ok: false, error: 'broke' }
      })
    )
    expect(await readAnalyses(runDir)).toEqual({
      a: { explanation: answer, model: 'old', error: null },
      b: { explanation: null, model: null, error: 'broke' }
    })
  })

  it('continues after a non-fatal error and records it', async () => {
    const { value, spy } = provider(async (user) => {
      if (user === 'text a') throw new ProviderError('declined', false)
      return good()
    })
    expect(await run(value)).toEqual({ error: null })
    expect(spy).toHaveBeenCalledTimes(3)
    expect((await readAnalyses(runDir)).a).toEqual({ explanation: null, model: null, error: 'declined' })
  })

  it.each([
    ['a fatal error', new ProviderError('bad key', true)],
    ['an unexpected error', new Error('bad key')]
  ])('stops after %s and returns its message', async (_name, thrown) => {
    const { value, spy } = provider(async () => {
      throw thrown
    })
    expect(await run(value)).toEqual({ error: 'bad key' })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(await readAnalyses(runDir)).toEqual({ a: { explanation: null, model: null, error: 'bad key' } })
  })

  it('keeps finished answers when cancelled', async () => {
    const controller = new AbortController()
    const { value, spy } = provider(async (user) => {
      if (user !== 'text b') return good()
      controller.abort()
      controller.signal.throwIfAborted()
      return good()
    })
    expect(await run(value, controller.signal)).toEqual({ error: null })
    expect(spy).toHaveBeenCalledTimes(2)
    expect(Object.keys(await readAnalyses(runDir))).toEqual(['a'])
  })
})
