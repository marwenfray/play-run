import { z } from 'zod'
import { PlayRunError } from '../../shared/errors'
import type { SuiteNode, TestCase, TestListing } from '../../shared/types'

type RawSpec = { title: string; line: number; tags?: string[] }
type RawSuite = { title: string; file: string; specs?: RawSpec[]; suites?: RawSuite[] }

const specSchema = z.object({
  title: z.string(),
  line: z.number(),
  tags: z.array(z.string()).optional()
})

const suiteSchema: z.ZodType<RawSuite> = z.lazy(() =>
  z.object({
    title: z.string(),
    file: z.string(),
    specs: z.array(specSchema).optional(),
    suites: z.array(suiteSchema).optional()
  })
)

const reportSchema = z.object({
  config: z.object({ projects: z.array(z.object({ name: z.string() })) }).optional(),
  suites: z.array(suiteSchema),
  errors: z.array(z.object({ message: z.string().optional() })).optional()
})

/** Converts the JSON reporter output of `playwright test --list`. */
export function parseListing(json: unknown): TestListing {
  const report = reportSchema.safeParse(json)
  if (!report.success) {
    throw new PlayRunError('LIST_FAILED', 'Playwright returned a test list in an unknown format.')
  }
  const { config, suites, errors = [] } = report.data
  return {
    projects: (config?.projects ?? []).map((project) => project.name).filter(Boolean),
    suites: suites.map(toSuite),
    errors: errors.map((error) => error.message ?? 'Unknown Playwright error'),
    baseUrlStatus: null
  }
}

function toSuite(raw: RawSuite): SuiteNode {
  const tests = new Map<string, TestCase>()
  for (const { title, line, tags = [] } of raw.specs ?? []) {
    tests.set(`${line}:${title}`, { title, line, tags })
  }
  return {
    title: raw.title,
    file: raw.file,
    tests: [...tests.values()],
    suites: (raw.suites ?? []).map(toSuite)
  }
}
