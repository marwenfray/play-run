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

export const runStartSchema = z.object({ workspaceId: id, options: runOptionsSchema })
export const runCancelSchema = z.object({ runId: id })
