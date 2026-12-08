import { z } from 'zod'
import type { BaseUrlStatus } from '../../shared/types'

const listingSchema = z.object({
  config: z.object({
    filteredProjects: z.array(
      z.object({ use: z.object({ baseURL: z.unknown().optional() }).optional() })
    )
  })
})

/** Did the projects actually end up with the base URL that was passed in? */
export function baseUrlStatus(listingJson: unknown, baseUrl: string): BaseUrlStatus {
  const listing = listingSchema.safeParse(listingJson)
  if (!listing.success || listing.data.config.filteredProjects.length === 0) return 'unknown'

  const base = baseUrl.replace(/\/+$/, '')
  const projects = listing.data.config.filteredProjects
  const using = projects.filter(({ use }) => {
    const value = use?.baseURL
    return typeof value === 'string' && (value === base || value.startsWith(`${base}/`))
  }).length
  if (using === projects.length) return 'applied'
  return using === 0 ? 'ignored' : 'partial'
}
