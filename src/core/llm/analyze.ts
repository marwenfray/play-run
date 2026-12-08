import { join } from 'node:path'
import { z } from 'zod'
import type { Payload, StoredAnalysis } from '../../shared/report'
import { createJsonStore } from '../config/json-store'
import { explanationSchema } from './explanation'
import type { Provider } from './provider'
import { ProviderError } from './provider-error'

const analysesSchema: z.ZodType<Record<string, StoredAnalysis>> = z.record(
  z.string(),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), explanation: explanationSchema, model: z.string() }),
    z.object({ ok: z.literal(false), error: z.string() })
  ])
)
const analysesStore = (runDir: string) =>
  createJsonStore(join(runDir, 'analysis.json'), analysesSchema, {})

export function readAnalyses(runDir: string): Promise<Record<string, StoredAnalysis>> {
  return analysesStore(runDir).read()
}

/** Explains the failures one at a time, saving each answer as it arrives. */
export async function analyzeRun(input: {
  runDir: string
  payload: Payload
  provider: Provider
  signal: AbortSignal
  onProgress(done: number, total: number): void
}): Promise<{ error: string | null }> {
  const { runDir, payload, provider, signal, onProgress } = input
  const store = analysesStore(runDir)
  const analyses = await store.read()
  const pending = payload.items.filter((item) => !analyses[item.testId]?.ok)
  onProgress(0, pending.length)

  let done = 0
  for (const item of pending) {
    if (signal.aborted) break
    let stop: string | null = null
    try {
      const answer = await provider.explain(payload.system, item.text, signal)
      analyses[item.testId] = { ok: true, ...answer }
    } catch (error) {
      if (signal.aborted) break
      const message = error instanceof Error ? error.message : String(error)
      analyses[item.testId] = { ok: false, error: message }
      if (!(error instanceof ProviderError) || error.fatal) stop = message
    }
    await store.write(analyses)
    if (stop) return { error: stop }
    onProgress(++done, pending.length)
  }
  return { error: null }
}
