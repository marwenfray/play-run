import { join } from 'node:path'
import { z } from 'zod'
import type { Payload, StoredAnalysis } from '../../shared/report'
import { createJsonStore } from '../config/json-store'
import { explanationSchema } from './explanation'
import type { Provider } from './provider'
import { ProviderError } from './provider-error'

// Earlier versions kept either an answer or an error, marked with `ok`.
const upgradeAnalysis = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null || !('ok' in value)) return value
  const old = value as { ok: boolean; explanation?: unknown; model?: unknown; error?: unknown }
  return old.ok
    ? { explanation: old.explanation, model: old.model, error: null }
    : { explanation: null, model: null, error: old.error }
}
const analysesSchema: z.ZodType<Record<string, StoredAnalysis>> = z.record(
  z.string(),
  z.preprocess(
    upgradeAnalysis,
    z.object({
      explanation: explanationSchema.nullable(),
      model: z.string().nullable(),
      error: z.string().nullable()
    })
  )
)
const analysesStore = (runDir: string) =>
  createJsonStore(join(runDir, 'analysis.json'), analysesSchema, {})

export function readAnalyses(runDir: string): Promise<Record<string, StoredAnalysis>> {
  return analysesStore(runDir).read()
}

/**
 * Explains every failure in the payload, one at a time, saving each answer as it
 * arrives. A failed attempt keeps the previous answer and records the error beside it.
 */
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
  const pending = payload.items
  onProgress(0, pending.length)

  let done = 0
  for (const item of pending) {
    if (signal.aborted) break
    let stop: string | null = null
    try {
      const answer = await provider.explain(payload.system, item.text, signal)
      analyses[item.testId] = { ...answer, error: null }
    } catch (error) {
      if (signal.aborted) break
      const message = error instanceof Error ? error.message : String(error)
      const previous = analyses[item.testId]
      analyses[item.testId] = {
        explanation: previous?.explanation ?? null,
        model: previous?.model ?? null,
        error: message
      }
      if (!(error instanceof ProviderError) || error.fatal) stop = message
    }
    await store.write(analyses)
    if (stop) return { error: stop }
    onProgress(++done, pending.length)
  }
  return { error: null }
}
