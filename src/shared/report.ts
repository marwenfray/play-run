export type Outcome = 'passed' | 'failed' | 'flaky' | 'skipped'

export type ReportTest = {
  id: string
  titlePath: string[]
  project: string
  file: string
  line: number
  outcome: Outcome
  durationMs: number
  retries: number
  error: { message: string; stack: string; snippet: string } | null
  steps: { title: string; durationMs: number; failed: boolean }[]
  attachments: { name: string; contentType: string; path: string | null }[]
}

export type RunReport = {
  startedAt: string
  durationMs: number
  counts: Record<Outcome, number>
  errors: string[]
  tests: ReportTest[]
}

/** How a run was made. Never holds env values. */
export type RunMeta = { workspaceRoot: string; envFile: string | null }

export type Explanation = {
  summary: string
  likelyCause: string
  suggestedFix: string
  confidence: 'low' | 'medium' | 'high'
}

export type StoredAnalysis =
  | { ok: true; explanation: Explanation; model: string }
  | { ok: false; error: string }

/** What would be sent to the model: one message per failed test. */
export type Payload = {
  system: string
  items: { testId: string; title: string; text: string }[]
  /** Failures over the limit, which are not sent. */
  omitted: number
}

/** One line of the results table. */
export type SummaryRow = {
  id: string
  title: string
  file: string
  project: string
  outcome: Outcome
  durationMs: number
}

/** The numbers behind the Results Summary tab. */
export type ReportSummary = {
  total: number
  counts: Record<Outcome, number>
  /** Wall-clock time of the run. */
  elapsedMs: number
  /** All the tests' own times added up; larger than elapsed when workers run in parallel. */
  testTimeMs: number
  rows: SummaryRow[]
}

export type ReportView = {
  html: string
  failures: number
  explained: number
  summary: ReportSummary
}

/** Shown to the user before anything is sent. */
export type LlmPreview = Payload & { destination: string; model: string; digest: string }
