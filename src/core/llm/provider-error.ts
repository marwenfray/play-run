/** `fatal` means the next request would fail the same way, so asking again is pointless. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly fatal: boolean
  ) {
    super(message)
    this.name = 'ProviderError'
  }
}

/** Server messages are shown to the user, so they are shortened and must not echo the key. */
export function serverDetail(message: unknown, apiKey: string | null): string {
  if (typeof message !== 'string') return ''
  const safe = apiKey ? message.replaceAll(apiKey, '[redacted]') : message
  return safe.slice(0, 300)
}
