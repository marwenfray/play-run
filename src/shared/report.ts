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
export type RunMeta = { workspaceRoot: string }

export type Explanation = {
  summary: string
  likelyCause: string
  suggestedFix: string
  confidence: 'low' | 'medium' | 'high'
}

/** The last good explanation of a test, and why the last attempt failed if it did. */
export type StoredAnalysis = {
  explanation: Explanation | null
  model: string | null
  error: string | null
}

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

/** One failed test in the failures list beside the report. */
export type FailureEntry = {
  testId: string
  title: string
  /** The model that wrote the current explanation, if there is one. */
  explainedBy: string | null
  /** Why the last attempt failed, if it did. */
  error: string | null
}

export type ReportView = {
  html: string
  failures: number
  explained: number
  failed: FailureEntry[]
  summary: ReportSummary
}

/** Shown to the user before anything is sent. */
export type LlmPreview = Payload & {
  destination: string
  model: string
  modelId: string
  modelName: string
  /** The one failure being explained, or null for all unexplained ones. */
  testId: string | null
  digest: string
}
