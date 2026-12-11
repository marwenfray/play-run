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

export type RunOptions = {
  projects: string[]
  workers: number | null
  headed: boolean
  grep: string | null
  grepInvert: string | null
  /** Only for configs without projects; Playwright rejects it otherwise. */
  browser: Browser | null
}

/** One thing picked in the test tree: a whole file, or a single test at a line of it. */
export type RunTarget = { file: string; line: number | null }

/** Where tests point. `envFile` is a file name in the workspace root, never a path. */
export type Environment = { envFile: string | null; baseUrl: string | null }

export type RunSettings = RunOptions & Environment

export const DEFAULT_SETTINGS: RunSettings = {
  projects: [],
  workers: null,
  headed: false,
  grep: null,
  grepInvert: null,
  browser: null,
  envFile: null,
  baseUrl: null
}

export type Preset = { id: string; name: string; settings: RunSettings }
export type WorkspaceSettings = { baseUrlVar: string; current: RunSettings; presets: Preset[] }

export type BaseUrlStatus = 'applied' | 'partial' | 'ignored' | 'unknown'

export type RunStatus = 'queued' | 'running' | 'passed' | 'failed' | 'cancelled' | 'error'

export type OutputStream = 'stdout' | 'stderr'

export type LlmProviderId = 'anthropic' | 'openai'
/** `baseUrl` is only used by OpenAI-compatible servers. */
export type LlmSettings = {
  enabled: boolean
  provider: LlmProviderId
  model: string
  baseUrl: string | null
}
/** What the renderer may know: never the key itself. */
export type LlmConfigView = LlmSettings & { hasKey: boolean; canStoreKey: boolean }

export type TestCase = { title: string; line: number; tags: string[] }
export type SuiteNode = { title: string; file: string; tests: TestCase[]; suites: SuiteNode[] }
export type TestListing = {
  projects: string[]
  suites: SuiteNode[]
  errors: string[]
  /** Null when no base URL was set. */
  baseUrlStatus: BaseUrlStatus | null
}
