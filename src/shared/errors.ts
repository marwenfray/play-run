export type ErrorCode =
  | 'CONFIG_NOT_FOUND'
  | 'PLAYWRIGHT_NOT_INSTALLED'
  | 'NODE_NOT_FOUND'
  | 'UNTRUSTED_WORKSPACE'
  | 'RUN_IN_PROGRESS'
  | 'NOT_FOUND'
  | 'LIST_FAILED'
  | 'ENV_FILE_UNAVAILABLE'
  | 'PRESET_LIMIT'
  | 'REPORT_UNAVAILABLE'
  | 'REDACTION_UNAVAILABLE'
  | 'LLM_NOT_CONFIGURED'
  | 'KEY_STORAGE_UNAVAILABLE'
  | 'LLM_DISABLED'
  | 'LLM_PREVIEW_STALE'
  | 'LLM_BUSY'
  | 'LLM_FAILED'
  | 'INVALID_INPUT'
  | 'UNEXPECTED'

export class PlayRunError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'PlayRunError'
  }
}
