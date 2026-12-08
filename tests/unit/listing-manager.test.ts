import { describe, expect, it } from 'vitest'
import { createListingManager } from '../../src/main/services/listing-manager'

describe('listing manager', () => {
  it('cancelAll aborts every listing and waits for it to end', async () => {
    let ended = 0
    const manager = createListingManager(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal!.addEventListener('abort', () =>
            setImmediate(() => {
              ended++
              reject(new Error('aborted'))
            })
          )
        })
    )
    const request = { workspaceRoot: '/w', configPath: '/w/c.ts' }
    const results = Promise.allSettled([manager.list(request), manager.list(request)])
    await manager.cancelAll()
    expect(ended).toBe(2)
    await results
  })
})
