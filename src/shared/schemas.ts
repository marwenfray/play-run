import { z } from 'zod'
import { presetById } from './model-presets'
import { BROWSERS, MODES, THEMES } from './types'

const id = z.string().min(1).max(64)

export const noInputSchema = z.undefined()
export const idSchema = z.object({ id })

export const runOptionsSchema = z.object({
  projects: z.array(z.string().max(200)).max(50),
  workers: z.number().int().min(1).max(64).nullable(),
  mode: z.enum(MODES),
  grep: z.string().max(500).nullable(),
  grepInvert: z.string().max(500).nullable(),
  browser: z.enum(BROWSERS).nullable()
})

export const presetNameSchema = z.string().trim().min(1).max(60)

// Settings saved by earlier versions had a headed flag, an env file and a base URL. The
// extra fields are dropped by the object schema; the flag becomes a mode.
const upgradeSettings = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null || 'mode' in value) return value
  const { headed, ...rest } = value as Record<string, unknown>
  return { ...rest, mode: headed === true ? 'headed' : 'headless' }
}
export const runSettingsSchema = z.preprocess(upgradeSettings, runOptionsSchema)

export const runTargetSchema = z.object({
  file: z.string().min(1).max(500),
  line: z.number().int().min(1).max(1_000_000).nullable()
})

export const runStartSchema = z.object({
  workspaceId: id,
  settings: runSettingsSchema,
  targets: z.array(runTargetSchema).max(500).default([])
})
export const listTestsSchema = z.object({
  id,
  target: z.object({ browser: z.enum(BROWSERS).nullable() })
})
export const workspaceIdSchema = z.object({ workspaceId: id })
export const presetSaveSchema = z.object({
  workspaceId: id,
  name: presetNameSchema,
  settings: runSettingsSchema
})
export const presetDeleteSchema = z.object({ workspaceId: id, presetId: id })
export const settingsUpdateSchema = z.object({
  workspaceId: id,
  patch: z.object({
    current: runSettingsSchema.optional()
  })
})
export const runCancelSchema = z.object({ runId: id })

// Plain http would expose the data on the network, so it is for this computer only.
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
function isLlmServerUrl(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.username || url.password || url.search || url.hash) return false
  return url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK.has(url.hostname))
}

const connectionFields = {
  provider: z.enum(['anthropic', 'openai']),
  model: z.string().trim().min(1).max(100),
  baseUrl: z.string().max(2000).refine(isLlmServerUrl).nullable()
}
const connectionIsConsistent = (s: { provider: string; baseUrl: string | null }) =>
  (s.provider === 'openai') === (s.baseUrl !== null)

export const llmSettingsSchema = z.object(connectionFields).refine(connectionIsConsistent)

export const modelInputSchema = z
  .object({
    ...connectionFields,
    id: z.uuid().nullable(),
    name: z.string().trim().min(1).max(60),
    preset: z.string().refine((value) => presetById(value) !== undefined)
  })
  .refine(connectionIsConsistent)

// Printable characters only, as it goes into a request header.
export const apiKeySchema = z
  .string()
  .trim()
  .max(500)
  .regex(/^[\x21-\x7e]+$/)

export const modelSaveSchema = z.object({
  model: modelInputSchema,
  apiKey: apiKeySchema.nullable().optional()
})
export const modelIdSchema = z.object({ id: z.uuid() })
export const modelSetActiveSchema = z.object({ id: z.uuid().nullable() })

// A run id names a folder, so only the exact shape the app creates is accepted.
export const reportRunSchema = z.object({ runId: z.uuid() })
export const themeSetSchema = z.object({ theme: z.enum(THEMES) })
export const llmPreviewSchema = z.object({
  runId: z.uuid(),
  modelId: z.uuid(),
  testId: z.string().min(1).max(500).nullable()
})
export const llmAnalyzeSchema = llmPreviewSchema.extend({
  digest: z.string().regex(/^[0-9a-f]{64}$/)
})
export const llmTestSchema = z.object({ modelId: z.uuid() })
