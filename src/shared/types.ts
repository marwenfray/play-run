export type Workspace = {
  id: string
  name: string
  rootPath: string
  configPath: string
  configCandidates: string[]
  trusted: boolean
  playwrightVersion: string
}

export type RecentWorkspace = {
  id: string
  name: string
  rootPath: string
  lastOpenedAt: string
}

export const BROWSERS = ['chromium', 'firefox', 'webkit', 'all'] as const
export type Browser = (typeof BROWSERS)[number]

export const MODES = ['headless', 'headed', 'ui'] as const
/** Headless and headed run in the terminal; ui opens Playwright's own window. */
export type Mode = (typeof MODES)[number]

export const THEMES = ['system', 'light', 'dark'] as const
/** System follows the Windows setting. */
export type Theme = (typeof THEMES)[number]

export type RunOptions = {
  projects: string[]
  workers: number | null
  mode: Mode
  grep: string | null
  grepInvert: string | null
  /** Only for configs without projects; Playwright rejects it otherwise. */
  browser: Browser | null
}

/** One thing picked in the test tree: a whole file, or a single test at a line of it. */
export type RunTarget = { file: string; line: number | null }

export type RunSettings = RunOptions

export const DEFAULT_SETTINGS: RunSettings = {
  projects: [],
  workers: null,
  mode: 'headless',
  grep: null,
  grepInvert: null,
  browser: null
}

export type Preset = { id: string; name: string; settings: RunSettings }
export type WorkspaceSettings = { current: RunSettings; presets: Preset[] }

export type RunStatus = 'queued' | 'running' | 'passed' | 'failed' | 'cancelled' | 'error'

export type OutputStream = 'stdout' | 'stderr'

export type LlmProviderId = 'anthropic' | 'openai'
/** `baseUrl` is only used by OpenAI-compatible servers. */
export type LlmSettings = {
  provider: LlmProviderId
  model: string
  baseUrl: string | null
}
/** A saved model. `preset` is the id from `MODEL_PRESETS` it was made from. */
export type ModelProfile = LlmSettings & { id: string; name: string; preset: string }
/** A model to save; a null id creates one. */
export type ModelInput = Omit<ModelProfile, 'id'> & { id: string | null }
/** What the renderer may know: never the key itself. */
export type ModelView = ModelProfile & { hasKey: boolean }
export type ModelsView = { models: ModelView[]; activeId: string | null; canStoreKey: boolean }

export type TestCase = { title: string; line: number; tags: string[] }
export type SuiteNode = { title: string; file: string; tests: TestCase[]; suites: SuiteNode[] }
export type TestListing = {
  projects: string[]
  suites: SuiteNode[]
  errors: string[]
}
