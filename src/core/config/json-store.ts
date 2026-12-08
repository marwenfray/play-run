import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { z } from 'zod'

/** A small validated JSON file. Writes are atomic and happen one at a time. */
export function createJsonStore<T>(filePath: string, schema: z.ZodType<T>, fallback: T) {
  let queue: Promise<unknown> = Promise.resolve()

  return {
    async read(): Promise<T> {
      const text = await readFile(filePath, 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null
        throw error
      })
      if (text === null) return structuredClone(fallback)
      try {
        return schema.parse(JSON.parse(text))
      } catch {
        // Keep the unreadable file for the user instead of overwriting it.
        await rename(filePath, `${filePath}.bak`).catch(() => {})
        return structuredClone(fallback)
      }
    },

    write(value: T): Promise<void> {
      const next = queue.then(async () => {
        await mkdir(dirname(filePath), { recursive: true })
        await writeFile(`${filePath}.tmp`, JSON.stringify(value, null, 2))
        await rename(`${filePath}.tmp`, filePath)
      })
      queue = next.catch(() => {})
      return next
    }
  }
}
