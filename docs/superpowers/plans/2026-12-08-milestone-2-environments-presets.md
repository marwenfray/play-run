# Play Run Milestone 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Named per-workspace presets that switch the target environment (env file, base URL) and run options, and survive a restart.

**Architecture:** Env-file handling and preset storage live in `src/core`. The renderer sends only an env file *name*; main and core read the values. Listing and running build their environment the same way.

**Tech Stack:** As Milestone 1. No new dependencies; `util.parseEnv` from Node.

**Spec:** `docs/superpowers/specs/2026-12-08-play-run-design.md`, section "Environments and presets".

## Global Constraints

- All Milestone 1 constraints still apply (`CLAUDE.md`).
- Env file **values** never cross IPC, are never logged, and are never persisted by Play Run.
- Env files: `.env` and `.env.*` in the workspace root, excluding names ending `.example`, `.sample`, `.template`. Regular files up to 1 MiB.
- Precedence, later wins: system environment, env file, base URL variable, reporter variables.
- `node` is resolved from the system environment only, never from an env file.
- Base URL: `http:` or `https:`, at most 2000 characters. Variable name matches `^[A-Za-z_][A-Za-z0-9_]{0,63}$` and is not `PATH`, `NODE_OPTIONS`, or starting with `PLAYWRIGHT_` / `PW_` (case-insensitive).
- Preset name 1-60 characters, unique per workspace (case-insensitive); at most 50 per workspace.
- Work on a branch `milestone-2`.

## Review Focus

1. A preset points at an env file that was renamed or deleted: clear message naming the file, no silent run without it. (Tasks 1, 5)
2. Env file with a BOM, CRLF, quotes, `#` inside quotes, multiline values: parsed as written. (Task 1)
3. Env file defining `PATH`, `FORCE_COLOR` or a reporter variable: node is still found and reports still go to the run folder. (Task 2)
4. Corrupt or hand-edited `presets.json`: backed up, app opens with defaults. (Task 3)
5. Switching presets quickly while tests are still listing: only the last selection's results are shown. (Task 5)

---

### Task 1: Env profiles

**Files:**
- Create: `src/core/config/env-profiles.ts`
- Modify: `src/shared/errors.ts` (add `'ENV_FILE_UNAVAILABLE'`)
- Test: `tests/unit/env-profiles.test.ts`

**Interfaces (Produces):**

```ts
listEnvProfiles(rootPath: string): Promise<string[]>            // names; '.env' first, then A-Z
readEnvProfile(rootPath: string, name: string): Promise<Record<string, string>>
  // throws ENV_FILE_UNAVAILABLE unless name is in listEnvProfiles(rootPath)
```

- [ ] **Step 1: Write failing tests**

```ts
it('lists env files, .env first, without examples or folders', ...)
  // files .env.staging, .env, .env.prod, .env.example, .env.sample, folder .env.d
  // -> ['.env', '.env.prod', '.env.staging']
it('parses BOM, CRLF, quotes, # and multiline values', async () => {
  // '﻿A=1\r\nB="x # y"\r\nC=\'two\nlines\'\r\n# comment\r\nexport D=4\r\n'
  expect(vars).toEqual({ A: '1', B: 'x # y', C: 'two\nlines', D: '4' })
})
it('rejects a missing file by name', ...)   // ENV_FILE_UNAVAILABLE, message contains '.env.qa'
it('rejects names that leave the folder', ...) // '../.env', 'sub/.env', 'package.json'
it('rejects a file over 1 MiB', ...)
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/env-profiles.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Strip the BOM and normalize CRLF to LF before `parseEnv`.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): read env profiles`

---

### Task 2: Environment, browser and filters in runs and listing

**Files:**
- Create: `src/core/runner/build-environment.ts`, `src/core/workspace/base-url-status.ts`
- Modify: `src/shared/types.ts`, `src/shared/schemas.ts`, `src/core/runner/build-args.ts`, `src/core/runner/run-session.ts`, `src/core/workspace/list-tests.ts`, `src/core/workspace/parse-listing.ts`, `src/core/index.ts`
- Modify: test files and `tests/unit/fake-api.ts` for the new `RunOptions` fields
- Test: `tests/unit/build-environment.test.ts`, `tests/unit/base-url-status.test.ts`, extend `build-args.test.ts`, `tests/integration/list-tests.test.ts`, `run-session.test.ts`

**Interfaces:**
- Consumes: `readEnvProfile`.
- Produces:

```ts
type Browser = 'chromium' | 'firefox' | 'webkit' | 'all'
type RunOptions = { projects: string[]; workers: number | null; headed: boolean
  grep: string | null; grepInvert: string | null; browser: Browser | null }
type Environment = { envFile: string | null; baseUrl: string | null }
type RunSettings = RunOptions & Environment
type BaseUrlStatus = 'applied' | 'partial' | 'ignored' | 'unknown'
type TestListing = { projects; suites; errors; baseUrlStatus: BaseUrlStatus | null }

buildEnvironment(input: { rootPath: string; environment: Environment; baseUrlVar: string
  systemEnv: NodeJS.ProcessEnv }): Promise<NodeJS.ProcessEnv>
baseUrlStatus(listingJson: unknown, baseUrl: string): BaseUrlStatus
// RunInput and listTests input gain: environment?: Environment; baseUrlVar?: string (default 'BASE_URL')
// RunInput.env / listTests env stay the *system* environment.
// listTests input also gains: browser?: Browser | null
```

- [ ] **Step 1: Write failing tests**

```ts
// build-environment
it('layers system, env file, then base URL', ...)
  // system {A:'sys',B:'sys',BASE_URL:'sys'}, file A=file BASE_URL=file, baseUrl 'http://x'
  // -> A 'file', B 'sys', BASE_URL 'http://x'
it('keeps the file value when the base URL field is empty', ...)
it('replaces a differently-cased system variable on Windows', ...) // system Path, file PATH -> one key
// build-args
it('adds grep-invert and browser', ...)  // '--grep-invert=@slow', '--browser=firefox'
it('omits browser when projects are selected', ...)
// base-url-status (filteredProjects[].use.baseURL)
// every project starts with the value -> 'applied'; some -> 'partial'; none -> 'ignored'
// no filteredProjects (older Playwright) -> 'unknown'
// integration: temp copy whose config has use: { baseURL: process.env.BASE_URL }
it('reports applied / ignored for the base URL', ...)
it('loads a config that depends on the env file', ...) // project name comes from process.env.PROJECT_NAME
it('gives the run the env file values', ...)           // spec asserts process.env.TARGET === 'staging'
it('ignores PATH and reporter variables from the env file for node and reports', ...)
  // file: PATH=nowhere, PLAYWRIGHT_JSON_OUTPUT_FILE=x.json -> 'passed', results.json in runDir
it('runs with --browser when the config has no projects', ...) // listing and run succeed
it('reports a filter that matches nothing as error, not failed', ...) // status 'error'
```

- [ ] **Step 2: Run** `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** `resolveNode` gets the system environment; the spawn gets the built one. `runOptionsSchema` gains `grepInvert` (max 500) and `browser` (enum, nullable). `no tests` means all of `stats.expected/unexpected/flaky/skipped` in `results.json` are 0.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`. Expected: exit 0.
- [ ] **Step 5: Commit** `feat(core): apply environments to listing and runs`

---

### Task 3: Preset storage

**Files:**
- Create: `src/core/config/preset-store.ts`
- Modify: `src/shared/types.ts`, `src/shared/schemas.ts`, `src/shared/errors.ts` (add `'PRESET_LIMIT'`), `src/core/index.ts`
- Test: `tests/unit/preset-store.test.ts`

**Interfaces:**
- Consumes: `createJsonStore`, `RunSettings`.
- Produces:

```ts
type Preset = { id: string; name: string; settings: RunSettings }
type WorkspaceSettings = { baseUrlVar: string; current: RunSettings; presets: Preset[] }
createPresetStore(storeFile: string): {
  get(workspaceId: string): Promise<WorkspaceSettings>
  update(workspaceId: string, patch: { baseUrlVar?: string; current?: RunSettings }): Promise<WorkspaceSettings>
  save(workspaceId: string, name: string, settings: RunSettings): Promise<WorkspaceSettings> // same name overwrites
  delete(workspaceId: string, presetId: string): Promise<WorkspaceSettings>
}
// schemas: runSettingsSchema, baseUrlSchema, baseUrlVarSchema, presetNameSchema
```

- [ ] **Step 1: Write failing tests**

```ts
it('starts with BASE_URL, empty settings and no presets', ...)
it('persists across instances and keeps workspaces apart', ...)
it('overwrites a preset with the same name in any case, keeping its id', ...)
it('refuses the 51st preset', ...)                 // PRESET_LIMIT
it('does not lose writes made at once', ...)
it('recovers from a corrupt file', ...)            // *.bak, defaults
it('validates base URL and variable name', ...)
  // ok: http://localhost:3000, APP_URL; not: file:///x, javascript:1, PATH, node_options, PW_X, '1A', 'A-B'
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, serializing read-modify-write as `workspace-registry.ts` does.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): store presets per workspace`

---

### Task 4: IPC and main process

**Files:**
- Create: `src/main/ipc/settings.ts`
- Modify: `src/shared/ipc.ts`, `src/shared/schemas.ts`, `src/preload/index.ts`, `src/main/index.ts`, `src/main/ipc/workspace.ts`, `src/main/ipc/run.ts`, `src/main/services/run-manager.ts`, `src/main/services/listing-manager.ts`, `CLAUDE.md` (only if a convention changes)
- Test: extend `run-manager.test.ts`, `handle.test.ts`

**Interfaces (Produces, on `window.playRun`):**

```ts
workspace.listTests(id: string, target: Environment & { browser: Browser | null })
preset.list(workspaceId): Promise<IpcResult<WorkspaceSettings>>
preset.save(workspaceId, name, settings): Promise<IpcResult<WorkspaceSettings>>
preset.delete(workspaceId, presetId): Promise<IpcResult<WorkspaceSettings>>
settings.update(workspaceId, patch): Promise<IpcResult<WorkspaceSettings>>
env.listProfiles(workspaceId): Promise<IpcResult<string[]>>
run.start(workspaceId, settings: RunSettings)
// run manager: start(workspace, settings: RunSettings, baseUrlVar: string)
```

Channels: `preset:list`, `preset:save`, `preset:delete`, `settings:update`, `env:listProfiles`. Store file: `userData/presets.json`.

- [ ] **Step 1: Write failing tests:** run manager passes `environment` and `baseUrlVar` to `startRun`; schemas reject a bad base URL, variable name, preset name, and an `envFile` containing `/` or `\`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `baseUrlVar` is read from the preset store in main, never taken from a run or list request. Every handler first resolves the workspace id through the registry.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint && npm run build`. Expected: exit 0.
- [ ] **Step 5: Commit** `feat: IPC for presets and environments`

---

### Task 5: Renderer state

**Files:**
- Modify: `src/renderer/src/stores/workspace-store.ts`, `tests/unit/fake-api.ts`
- Test: extend `tests/unit/workspace-store.test.ts`

**Interfaces (Produces):**

```ts
// added state: settings: RunSettings (replaces options); presets: Preset[]; envFiles: string[]
//   baseUrlVar: string; selectedPresetId: string | null
// actions: setSettings(patch), selectPreset(id | null), savePreset(name), deletePreset(id),
//   setBaseUrlVar(name), refresh()
```

- [ ] **Step 1: Write failing tests**

```ts
it('restores the last used settings when a workspace opens', ...)
it('applies a preset and re-lists with its environment', ...)
it('shows only the latest selection when presets change quickly', ...)
it('re-lists only when env file, base URL or browser changed', ...) // not for workers or grep
it('clears the preset selection when a setting is edited', ...)
it('keeps a missing env file selected and shows why listing failed', ...)
it('clears browser when the config has projects', ...)
it('saves the current settings for next time', ...)  // settings.update after change
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Base URL edits apply on blur or Enter (the component calls `setSettings` then), so typing does not list on every key. `refresh()` re-reads env files and re-lists.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): preset and environment state`

---

### Task 6: UI, end-to-end test and docs

**Files:**
- Create: `src/renderer/src/features/run-config/EnvironmentBar.tsx`, `PresetPicker.tsx`, `TagFilter.tsx`, `tests/fixtures/sample-pw-project/.env.staging`, `tests/fixtures/sample-pw-project/tests/env.spec.ts`
- Modify: `RunOptionsForm.tsx`, `App.tsx`, `WorkspacePanel.tsx`, `tests/fixtures/sample-pw-project/playwright.config.ts`, `tests/e2e/smoke.spec.ts`, `.gitignore` (un-ignore the fixture env file), `README.md`, the spec's status line

**Interfaces:** Consumes Task 5's store.

- [ ] **Step 1: Extend the fixture.** Config gains `use: { baseURL: process.env.BASE_URL }`; `.env.staging` has `TARGET=staging`; `env.spec.ts` test `reads the environment` logs `target=<TARGET> url=<baseURL>`. Update the integration tests' expected file list.
- [ ] **Step 2: Write the failing end-to-end steps:** choose `.env.staging`, enter `http://staging.test`, save preset `staging`; run with grep `environment`, expect `target=staging url=http://staging.test`; save `local` with no env file and `http://localhost:3000`, run, expect that URL; restart the app with the same user data, select `staging`, run, expect the staging values.
- [ ] **Step 3: Run** `npm run build && npm run test:e2e`. Expected: FAIL.
- [ ] **Step 4: Implement the UI** (use the `frontend-design` skill; follow the existing tokens). An environment row above the run options: preset picker with Save and Delete, env file, base URL, variable name. Browser select only when there are no projects. "Exclude tests matching" field; tag chips from the listing that fill the filter. A Refresh button beside "Tests". Warnings: `ignored` "Your config does not use <VAR>, so the base URL has no effect."; `partial` "Some projects set their own base URL."; `unknown` says nothing. Controls are disabled during a run.
- [ ] **Step 5: Verify** `npm test && npm run typecheck && npm run lint && npm run build && npm run test:e2e`. Expected: exit 0.
- [ ] **Step 6: Commit** `feat(ui): environments and presets`
