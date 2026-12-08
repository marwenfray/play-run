import type { IpcMainInvokeEvent } from 'electron'
import type { z } from 'zod'
import { PlayRunError, type ErrorCode } from '../../shared/errors'
import type { IpcResult } from '../../shared/ipc'

const failure = (code: ErrorCode, message: string) =>
  ({ ok: false, error: { code, message } }) as const

/** Validates sender and payload, and turns every outcome into an IpcResult. */
export function wrapHandler<I, O>(
  schema: z.ZodType<I>,
  isTrustedSender: (event: IpcMainInvokeEvent) => boolean,
  fn: (input: I) => Promise<O>
) {
  return async (event: IpcMainInvokeEvent, raw: unknown): Promise<IpcResult<O>> => {
    if (!isTrustedSender(event)) return failure('INVALID_INPUT', 'Request from an unknown sender.')
    const input = schema.safeParse(raw)
    if (!input.success) return failure('INVALID_INPUT', 'The request was not valid.')
    try {
      return { ok: true, data: await fn(input.data) }
    } catch (error) {
      if (error instanceof PlayRunError) return failure(error.code, error.message)
      return failure('UNEXPECTED', error instanceof Error ? error.message : String(error))
    }
  }
}

export type Register = <I, O>(
  channel: string,
  schema: z.ZodType<I>,
  fn: (input: I) => Promise<O>
) => void
