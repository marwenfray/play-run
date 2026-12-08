// Public surface of the Electron-free engine (used by the app, and later by a CLI or MCP server).
export { createWorkspaceRegistry, type WorkspaceRegistry } from './config/workspace-registry'
export { createPresetStore, type PresetStore } from './config/preset-store'
export { listEnvProfiles } from './config/env-profiles'
export { listTests, type ListInput } from './workspace/list-tests'
export { startRun, type RunHandlers, type RunInput, type RunResult, type RunSession } from './runner/run-session'
export { readRun } from './report/read-run'
export { renderReport } from './report/render-report'
export { loadScreenshots } from './report/load-screenshots'
