import type { listTests } from '../../core'
import type { TestListing } from '../../shared/types'

/** Tracks test listings so quitting can stop their processes. */
export function createListingManager(list: typeof listTests) {
  const running = new Map<AbortController, Promise<unknown>>()

  return {
    list(input: { workspaceRoot: string; configPath: string }): Promise<TestListing> {
      const controller = new AbortController()
      const result = list({ ...input, signal: controller.signal })
      running.set(
        controller,
        result.catch(() => {}).finally(() => running.delete(controller))
      )
      return result
    },
    async cancelAll(): Promise<void> {
      const pending = [...running.values()]
      for (const controller of running.keys()) controller.abort()
      await Promise.all(pending)
    }
  }
}

export type ListingManager = ReturnType<typeof createListingManager>
