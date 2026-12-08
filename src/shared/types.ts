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

export type RunOptions = {
  projects: string[]
  workers: number | null
  headed: boolean
  grep: string | null
}

export type RunStatus = 'queued' | 'running' | 'passed' | 'failed' | 'cancelled' | 'error'

export type OutputStream = 'stdout' | 'stderr'

export type TestCase = { title: string; line: number; tags: string[] }
export type SuiteNode = { title: string; file: string; tests: TestCase[]; suites: SuiteNode[] }
export type TestListing = { projects: string[]; suites: SuiteNode[]; errors: string[] }
