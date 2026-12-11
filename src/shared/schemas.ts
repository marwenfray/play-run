import { z } from 'zod'
import { BROWSERS } from './types'

const id = z.string().min(1).max(64)

export const noInputSchema = z.undefined()
export const idSchema = z.object({ id })

export const runOptionsSchema = z.object({
  projects: z.array(z.string().max(200)).max(50),
  workers: z.number().int().min(1).max(64).nullable(),
  headed: z.boolean(),
  grep: z.string().max(500).nullable(),
  grepInvert: z.string().max(500).nullable(),
  browser: z.enum(BROWSERS).nullable()
})

export const envFileSchema = z
  .string()
  .max(200)
  .regex(/^[^/\\]+$/)
export const baseUrlSchema = z.url({ protocol: /^https?$/ }).max(2000)

// Names that would change how the test process itself starts or reports.
const RESERVED_VAR = /^(PATH$|NODE_OPTIONS$|PLAYWRIGHT_|PW_)/i
export const baseUrlVarSchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/)
  .refine((name) => !RESERVED_VAR.test(name))

export const presetNameSchema = z.string().trim().min(1).max(60)

export const environmentSchema = z.object({
  envFile: envFileSchema.nullable(),
  baseUrl: baseUrlSchema.nullable()
})
export const runSettingsSchema = runOptionsSchema.extend(environmentSchema.shape)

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
  target: environmentSchema.extend({ browser: z.enum(BROWSERS).nullable() })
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
    baseUrlVar: baseUrlVarSchema.optional(),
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

export const llmSettingsSchema = z
  .object({
    enabled: z.boolean(),
    provider: z.enum(['anthropic', 'openai']),
    model: z.string().trim().min(1).max(100),
    baseUrl: z.string().max(2000).refine(isLlmServerUrl).nullable()
  })
  .refine((s) => (s.provider === 'openai') === (s.baseUrl !== null))

// A run id names a folder, so only the exact shape the app creates is accepted.
export const reportRunSchema = z.object({ runId: z.uuid() })
export const llmAnalyzeSchema = z.object({
  runId: z.uuid(),
  digest: z.string().regex(/^[0-9a-f]{64}$/)
})
export const llmSetConfigSchema = z.object({
  settings: llmSettingsSchema,
  // Printable characters only, as it goes into a request header.
  apiKey: z
    .string()
    .trim()
    .max(500)
    .regex(/^[\x21-\x7e]+$/)
    .nullable()
    .optional()
})
