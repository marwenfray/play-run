# Play Run Milestone 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A secure Electron app that opens a Playwright project, lists its tests, runs them with live colored output, and cancels cleanly.

**Architecture:** Electron-free logic in `src/core`, typed IPC contract in `src/shared`, thin handlers in `src/main`, React UI in `src/renderer`. Tests run through the target project's own Playwright CLI in a `child_process`.

**Tech Stack:** Electron 45, electron-vite 6, Vite 8, React 19, TypeScript 6.0, Tailwind 4, @xterm/xterm 6, zustand 5, zod 4, tree-kill, Vitest 5, @playwright/test 1.65.

**Spec:** `docs/superpowers/specs/2026-12-08-play-run-design.md`

## Global Constraints

- Node `>=22.12.0`; npm; TypeScript `~6.0.3` (not 7).
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- `src/core` never imports Electron, React or DOM types.
- Never spawn with `shell: true`.
- Channel names `domain:action`, defined only in `src/shared/ipc.ts`.
- No project code runs before the workspace is trusted.
- Never write into the target project (Playwright's own `.last-run.json` goes to the run folder via `--output`).
- Supported target projects: `@playwright/test` 1.40 or later.
- `CLAUDE.md` already exists; update it only if a command name changes.

## Review Focus

1. Project path containing spaces, `&`, parentheses or non-ASCII characters: lists and runs normally. (Task 4)
2. Folder with a config but no installed `node_modules`: clear "run npm install" error, no crash. (Task 2)
3. Config or spec file with a syntax error: the error text is shown, not an empty test list. (Task 5)
4. Quitting the app during a run: the whole process tree is killed. (Task 7)
5. Grep text that starts with `-` or contains quotes and `|`: reaches Playwright as one literal value. (Task 3)

---

### Task 1: Secure scaffold and tooling

**Files:**
- Create: `package.json`, `electron.vite.config.ts`, `electron-builder.yml`, `eslint.config.js`, `vitest.config.ts`, `.gitignore`, `tsconfig.json`, `tsconfig.core.json`, `tsconfig.node.json`, `tsconfig.web.json`
- Create: `src/main/index.ts`, `src/main/window.ts`, `src/preload/index.ts`, `src/renderer/index.html`, `src/renderer/src/main.tsx`, `src/renderer/src/app/App.tsx`, `src/renderer/src/index.css`, `src/core/index.ts`, `src/shared/ipc.ts`
- Test: `tests/unit/window-options.test.ts`

**Interfaces:**
- Produces: `buildWindowOptions(preloadPath: string): Electron.BrowserWindowConstructorOptions` in `src/main/window.ts` (type-only Electron import, so it is testable in Node); `createMainWindow(): BrowserWindow` in `src/main/index.ts`.
- Produces: npm scripts exactly as listed in `CLAUDE.md`.

- [ ] **Step 1: Create `package.json` and install**

`"type": "module"`, `"main": "out/main/index.js"`, `engines.node ">=22.12.0"`.
Dependencies: `tree-kill@^1.2.2`, `zod@^4`.
Dev: `electron@^45`, `electron-vite@^6`, `electron-builder@^26`, `vite@^8`, `@vitejs/plugin-react@^6`, `react@^19`, `react-dom@^19`, `@types/react`, `@types/react-dom`, `@types/node@^22`, `typescript@~6.0.3`, `tailwindcss@^4`, `@tailwindcss/vite@^4`, `@xterm/xterm@^6`, `@xterm/addon-fit`, `zustand@^5`, `vitest@^5`, `@playwright/test@^1.65`, `eslint@^10`, `typescript-eslint`.

Run: `npm install`. Expected: exit 0, no unmet peer dependency errors. If a peer conflict appears, report it; do not use `--force`.

- [ ] **Step 2: Write the failing test**

```ts
it('locks down the renderer', () => {
  const { webPreferences } = buildWindowOptions('/p/index.cjs')
  expect(webPreferences).toMatchObject({
    contextIsolation: true, nodeIntegration: false, sandbox: true,
    webSecurity: true, preload: '/p/index.cjs'
  })
})
```

- [ ] **Step 3: Run it.** `npx vitest run tests/unit/window-options.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 4: Implement the scaffold**

- Preload must build as CommonJS (`out/preload/index.cjs`): a sandboxed preload cannot be ESM, and may `require` only `electron`, so bundle everything else.
- `createMainWindow`: deny `setWindowOpenHandler`, `preventDefault` on `will-navigate`, deny all permission requests.
- Production CSP, as a meta tag: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'`. Relax only in dev for Vite hot reload, through a Vite HTML transform.
- `App.tsx` renders the heading "Play Run".

- [ ] **Step 5: Add boundary lint rules**

`no-restricted-imports` per folder following the table in `CLAUDE.md`. `tsconfig.core.json` uses `lib: ["ES2023"]` and `types: ["node"]`.

- [ ] **Step 6: Verify**

Run: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Expected: all exit 0.
Prove the boundary: add `import 'electron'` to `src/core/index.ts`, run `npm run lint`, expect an error, then remove it.
Run `npm run dev`: a window shows "Play Run" and `typeof window.require` is `'undefined'` in DevTools.

- [ ] **Step 7: Commit** `chore: scaffold secure Electron app`

---

### Task 2: Shared types and workspace detection

**Files:**
- Create: `src/shared/types.ts`, `src/shared/errors.ts`, `src/core/workspace/detect-config.ts`, `src/core/workspace/resolve-playwright.ts`
- Test: `tests/unit/workspace.test.ts` (build temp folders with `fs.mkdtemp`)

**Interfaces (Produces):**

```ts
// shared/types.ts
type Workspace = { id: string; name: string; rootPath: string; configPath: string;
  configCandidates: string[]; trusted: boolean; playwrightVersion: string }
type RecentWorkspace = { id: string; name: string; rootPath: string; lastOpenedAt: string }
type RunOptions = { projects: string[]; workers: number | null; headed: boolean; grep: string | null }
type RunStatus = 'queued' | 'running' | 'passed' | 'failed' | 'cancelled' | 'error'
type TestCase = { title: string; line: number; tags: string[] }
type SuiteNode = { title: string; file: string; tests: TestCase[]; suites: SuiteNode[] }
type TestListing = { projects: string[]; suites: SuiteNode[]; errors: string[] }
// shared/errors.ts
type ErrorCode = 'CONFIG_NOT_FOUND' | 'PLAYWRIGHT_NOT_INSTALLED' | 'NODE_NOT_FOUND'
  | 'UNTRUSTED_WORKSPACE' | 'RUN_IN_PROGRESS' | 'NOT_FOUND' | 'LIST_FAILED'
  | 'INVALID_INPUT' | 'UNEXPECTED'
class PlayRunError extends Error { constructor(code: ErrorCode, message: string) }
// core
detectConfigs(rootPath: string): Promise<string[]>   // absolute paths, preference order
resolvePlaywright(rootPath: string): Promise<{ cliPath: string; version: string }>
```

- [ ] **Step 1: Write failing tests**

```ts
it('orders ts before js', ...)      // both present -> [.../playwright.config.ts, .../playwright.config.js]
it('returns [] without a config', ...)
it('finds a hoisted install in a parent folder', ...) // cliPath ends with node_modules/@playwright/test/cli.js
it('explains a missing install', async () => {
  await expect(resolvePlaywright(emptyDir)).rejects.toMatchObject({
    code: 'PLAYWRIGHT_NOT_INSTALLED', message: expect.stringContaining('npm install') })
})
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/workspace.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Order: `playwright.config.` + `ts, js, mts, mjs, cts, cjs`. Resolve by walking up parent folders for `node_modules/@playwright/test/package.json`.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): detect Playwright workspaces`

---

### Task 3: Build Playwright arguments and environment

**Files:**
- Create: `src/core/runner/build-args.ts`
- Test: `tests/unit/build-args.test.ts`

**Interfaces:**
- Consumes: `RunOptions`.
- Produces: `buildTestCommand(input: { cliPath: string; configPath: string; runDir: string; options: RunOptions; baseEnv: NodeJS.ProcessEnv; columns?: number }): { args: string[]; env: NodeJS.ProcessEnv }`

- [ ] **Step 1: Write failing tests**

```ts
it('builds the full argument list', () => {
  const { args, env } = buildTestCommand({ cliPath: 'cli.js', configPath: 'c.ts', runDir: 'r',
    options: { projects: ['chromium', 'web kit'], workers: 2, headed: true, grep: '@smoke' },
    baseEnv: {}, columns: 120 })
  expect(args).toEqual(['cli.js', 'test', '--config=c.ts', '--reporter=list,json,html',
    `--output=${join('r', 'artifacts')}`, '--project=chromium', '--project=web kit',
    '--workers=2', '--headed', '--grep=@smoke'])
  expect(env).toMatchObject({
    FORCE_COLOR: '1', PLAYWRIGHT_FORCE_TTY: '120',
    PLAYWRIGHT_JSON_OUTPUT_NAME: join('r', 'results.json'),
    PLAYWRIGHT_JSON_OUTPUT_FILE: join('r', 'results.json'),
    PLAYWRIGHT_HTML_OUTPUT_DIR: join('r', 'html'), PLAYWRIGHT_HTML_OPEN: 'never' })
})
it('omits unset options', ...)  // [], null, false, null -> only the first five args
it('keeps hostile grep text literal', ...) // grep `-x "a"|b` -> args contains exactly `--grep=-x "a"|b`
it('removes NO_COLOR', ...)     // baseEnv { NO_COLOR: '1' } -> env.NO_COLOR undefined
it('removes ELECTRON_RUN_AS_NODE', ...)
```

`columns` defaults to 100.

- [ ] **Step 2: Run** `npx vitest run tests/unit/build-args.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Both JSON variables are set because older Playwright reads `_NAME` and newer reads `_FILE`.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): build Playwright command`

---

### Task 4: Run sessions and process-tree cancellation

**Files:**
- Create: `src/core/runner/resolve-node.ts`, `src/core/runner/kill-tree.ts`, `src/core/runner/run-session.ts`
- Create: `tests/fixtures/sample-pw-project/playwright.config.ts`, `tests/pass.spec.ts`, `tests/fail.spec.ts`, `tests/slow.spec.ts` (inside that folder)
- Test: `tests/integration/run-session.test.ts`

The fixture's specs use no `page` fixture, so no browser download is needed. It has projects `alpha` and `beta`, `testDir: './tests'`. `slow.spec.ts` waits 60 s.

**Interfaces:**
- Consumes: `resolvePlaywright`, `buildTestCommand`, `PlayRunError`.
- Produces:

```ts
resolveNode(env: NodeJS.ProcessEnv): Promise<string>          // throws NODE_NOT_FOUND
killTree(child: ChildProcess, graceMs?: number): Promise<void> // default 5000
startRun(input: { workspaceRoot: string; configPath: string; runDir: string;
    options: RunOptions; env?: NodeJS.ProcessEnv; columns?: number },
  handlers: { onOutput(stream: 'stdout' | 'stderr', chunk: string): void
              onStatus(status: RunStatus): void }
): Promise<{ done: Promise<{ status: RunStatus; exitCode: number | null }>; cancel(): Promise<void> }>
```

- [ ] **Step 1: Write failing tests**

```ts
it('passes', ...)   // grep 'passes' -> status 'passed', exitCode 0, results.json exists in runDir
it('fails', ...)    // grep 'fails'  -> status 'failed', stdout contains '\u001b['
it('cancels and leaves no processes', ...)
  // grep 'slow'; slow spec writes process.pid (the worker) to the file in env PID_FILE;
  // cancel() -> status 'cancelled'; process.kill(workerPid, 0) throws within 10 s
it('runs from a path with spaces, & () and é', ...)
  // copy the fixture to `<tmp>/a b & (c) é/`, junction node_modules, expect 'passed'
it('reports a missing node', ...) // resolveNode({ PATH: '' }) rejects NODE_NOT_FOUND
```

Status mapping: cancelled → `cancelled`; exit 0 → `passed`; exit 1 with `results.json` written → `failed`; anything else → `error`.

- [ ] **Step 2: Run** `npx vitest run tests/integration/run-session.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**

- `resolveNode`: search `PATH` for `node` / `node.exe`; on macOS and Linux also try `/usr/local/bin`, `/opt/homebrew/bin` (GUI apps get a short PATH). The fallback must not apply when a test passes an explicit `PATH: ''` on Windows; on POSIX, skip that test.
- Spawn with `cwd: workspaceRoot`, `detached: process.platform !== 'win32'`, `windowsHide: true`.
- `setEncoding('utf8')` on both streams so multibyte characters are not split.
- `killTree`: on POSIX send `SIGINT` to the process group so Playwright closes its browsers, wait `graceMs`, then `tree-kill` with `SIGKILL`. On Windows call `tree-kill` at once (`taskkill /T /F`; there is no graceful signal).

- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): run and cancel Playwright sessions`

---

### Task 5: List projects and tests

**Files:**
- Create: `src/core/workspace/list-tests.ts`, `src/core/workspace/parse-listing.ts`
- Test: `tests/unit/parse-listing.test.ts`, `tests/integration/list-tests.test.ts`

**Interfaces:**
- Consumes: `resolvePlaywright`, `resolveNode`, `killTree`, `TestListing`.
- Produces: `parseListing(json: unknown): TestListing`; `listTests(input: { workspaceRoot: string; configPath: string; env?: NodeJS.ProcessEnv; timeoutMs?: number }): Promise<TestListing>` (default timeout 60000).

- [ ] **Step 1: Capture the real output first**

The JSON shape of `--list` is undocumented. Run in the fixture and read the file:
`node ../../../node_modules/@playwright/test/cli.js test --list --reporter=json` with `PLAYWRIGHT_JSON_OUTPUT_NAME` set to a temp path. Save a trimmed copy as `tests/unit/listing.sample.json`.

- [ ] **Step 2: Write failing tests**

```ts
// integration
expect(listing.projects).toEqual(['alpha', 'beta'])
expect(listing.suites.map(s => s.file).sort()).toEqual(['fail.spec.ts', 'pass.spec.ts', 'slow.spec.ts'])
expect(listing.errors).toEqual([])
it('surfaces a syntax error', ...)  // temp copy with a broken spec -> errors[0] contains the file name
// unit
it('merges the same test listed for two projects into one TestCase', ...)
it('throws LIST_FAILED on unrecognised JSON', ...)
```

- [ ] **Step 3: Run** both files. Expected: FAIL.
- [ ] **Step 4: Implement.** Write JSON to a temp file (config `console.log` would corrupt stdout). Delete it afterwards. No file produced → `LIST_FAILED` with the last 4000 characters of stderr. Adjust expected paths only if the captured output differs, and record that in the commit message.
- [ ] **Step 5: Run again.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(core): list Playwright projects and tests`

---

### Task 6: Recent workspaces and trust

**Files:**
- Create: `src/core/config/json-store.ts`, `src/core/config/workspace-registry.ts`
- Modify: `src/core/index.ts` (export the public API of Tasks 2-6)
- Test: `tests/unit/workspace-registry.test.ts`

**Interfaces:**
- Produces:

```ts
createJsonStore<T>(filePath: string, schema: z.ZodType<T>, fallback: T):
  { read(): Promise<T>; write(value: T): Promise<void> }
createWorkspaceRegistry(storeFile: string): {
  open(rootPath: string): Promise<Workspace>   // detects, resolves, records as recent
  openById(id: string): Promise<Workspace>     // NOT_FOUND
  get(id: string): Promise<Workspace>
  listRecent(): Promise<RecentWorkspace[]>     // newest first, max 10
  trust(id: string): Promise<Workspace>
}
```

- [ ] **Step 1: Write failing tests**

```ts
it('persists recents and trust across instances', ...)
it('reopening moves a folder to the front without duplicating it', ...)
it('keeps at most 10', ...)
it('starts untrusted', ...)
it('recovers from a corrupt file', ...) // '{oops' -> listRecent() === [] and the file is renamed *.bak
it('rejects openById for a deleted folder', ...) // code 'NOT_FOUND'
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `id` = first 16 hex of SHA-256 of the real path (lower-cased on Windows). Write atomically (temp file, then rename) and serialize writes.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): persist workspaces and trust`

---

### Task 7: IPC contract, handlers and preload

**Files:**
- Modify: `src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts`
- Create: `src/shared/schemas.ts`, `src/main/ipc/handle.ts`, `src/main/ipc/workspace.ts`, `src/main/ipc/run.ts`, `src/main/services/run-manager.ts`, `src/renderer/src/env.d.ts`
- Test: `tests/unit/handle.test.ts`, `tests/unit/run-manager.test.ts`

**Interfaces:**
- Consumes: the `src/core` public API.
- Produces:

```ts
type IpcResult<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } }
interface PlayRunApi {            // window.playRun
  workspace: {
    pick(): Promise<IpcResult<Workspace | null>>
    openRecent(id: string): Promise<IpcResult<Workspace>>
    listRecent(): Promise<IpcResult<RecentWorkspace[]>>
    trust(id: string): Promise<IpcResult<Workspace>>
    listTests(id: string): Promise<IpcResult<TestListing>>
  }
  run: {
    start(workspaceId: string, options: RunOptions): Promise<IpcResult<{ runId: string }>>
    cancel(runId: string): Promise<IpcResult<null>>
    onOutput(cb: (e: { runId: string; stream: 'stdout' | 'stderr'; chunk: string }) => void): () => void
    onStatus(cb: (e: { runId: string; status: RunStatus; exitCode: number | null }) => void): () => void
  }
}
// main
wrapHandler<I, O>(schema: z.ZodType<I>, isTrustedSender: (e) => boolean, fn: (input: I) => Promise<O>):
  (event, raw: unknown) => Promise<IpcResult<O>>
createRunManager(deps: { startRun: typeof startRun; runsDir: string; emit(channel, payload): void }):
  { start(ws: Workspace, options: RunOptions): Promise<{ runId: string }>
    cancel(runId: string): Promise<void>; cancelAll(): Promise<void> }
```

`runOptionsSchema`: `workers` integer 1-64 or null; `projects` at most 50 strings; `grep` at most 500 characters.

- [ ] **Step 1: Write failing tests**

```ts
it('rejects an untrusted sender without calling the function', ...)  // INVALID_INPUT
it('rejects a bad payload', ...)                                     // INVALID_INPUT
it('maps PlayRunError to its code and others to UNEXPECTED', ...)
it('refuses to run an untrusted workspace', ...)                     // UNTRUSTED_WORKSPACE
it('allows only one run at a time', ...)                             // RUN_IN_PROGRESS
it('cancelAll cancels the active run and resolves', ...)
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `listTests` also refuses untrusted workspaces. The trusted sender is the main window's top frame. `workspace:pick` uses `dialog.showOpenDialog` with `openDirectory`. Store files: `userData/workspaces.json`, `userData/runs/<runId>/`. On `before-quit`, `preventDefault`, await `cancelAll()`, then quit; a second quit event must not loop.
- [ ] **Step 4: Verify.** `npm test && npm run typecheck && npm run lint && npm run build`. Expected: exit 0.
- [ ] **Step 5: Commit** `feat: typed IPC for workspaces and runs`

---

### Task 8: Workspace and run options UI

**Files:**
- Create: `src/renderer/src/stores/workspace-store.ts`, `src/renderer/src/features/workspace/WorkspacePanel.tsx`, `TestTree.tsx`, `TrustPrompt.tsx`, `src/renderer/src/features/run-config/RunOptionsForm.tsx`
- Modify: `src/renderer/src/app/App.tsx`
- Test: `tests/unit/workspace-store.test.ts` (fake `PlayRunApi`)

**Interfaces:**
- Consumes: `PlayRunApi`.
- Produces: `createWorkspaceStore(api: PlayRunApi)` with state `{ workspace: Workspace | null; recents; listing: TestListing | null; options: RunOptions; error: string | null; loading: boolean }` and actions `loadRecents()`, `pick()`, `openRecent(id)`, `trust()`, `setOptions(partial)`.

- [ ] **Step 1: Write failing tests**

```ts
it('does not list tests before trust', ...)
it('lists tests after trust', ...)
it('keeps the current workspace when the folder dialog is cancelled', ...)
it('resets options and listing when switching workspace', ...)
it('shows the error message from a failed result', ...)
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Use the `frontend-design` skill for the visual pass. Layout: left, recents and test tree; top right, run options (project checkboxes, workers, headed, grep); below, the terminal area. `listing.errors` are shown verbatim as text. The trust prompt says that listing and running execute code from the folder.
- [ ] **Step 4: Verify.** Tests pass; in `npm run dev` open the fixture, trust it, see projects `alpha` and `beta`.
- [ ] **Step 5: Commit** `feat(ui): workspace loader and run options`

---

### Task 9: Terminal view, run controls and smoke test

**Files:**
- Create: `src/renderer/src/features/terminal/TerminalView.tsx`, `RunControls.tsx`, `src/renderer/src/stores/run-store.ts`, `tests/e2e/smoke.spec.ts`, `playwright.e2e.config.ts`, `README.md`
- Modify: `src/renderer/src/app/App.tsx`, `src/main/index.ts`
- Test: `tests/unit/run-store.test.ts`

**Interfaces:**
- Consumes: `PlayRunApi.run`, workspace store.
- Produces: `createRunStore(api)` with `{ status: RunStatus | 'idle'; runId: string | null }`, `start(workspaceId, options)`, `cancel()`.

- [ ] **Step 1: Write failing tests**

```ts
it('applies a status event that arrives before start resolves', ...)
it('ignores events from an older run', ...)
it('enables cancel only while queued or running', ...)
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** xterm with `convertEol: true` (pipes emit bare `\n`), `disableStdin: true`, `scrollback: 10000`, fit addon, cleared on each new run. Do not add link or clipboard addons: output is untrusted. While a run is active, disable switching workspace.
- [ ] **Step 4: Write the smoke test**

Launch the built app with Playwright `_electron` and a temporary `--user-data-dir`. Stub `dialog.showOpenDialog` through `app.evaluate` to return the fixture path. Open, trust, set grep `passes`, run, and assert the status text reads `passed` and the terminal contains `1 passed` or `2 passed`.

Run: `npm run build && npm run test:e2e`. Expected: 1 passed.

- [ ] **Step 5: Full verification**

Run: `npm test && npm run typecheck && npm run lint && npm run build`. Expected: exit 0.

- [ ] **Step 6: Verify the milestone with real browsers**

Needs `npx playwright install chromium` (a download: ask first). In a temporary copy of the fixture outside the repo, add a spec that opens a page and waits 60 s. Run it headed from the app, then Cancel; repeat and quit the app instead. After each, `Get-Process | Where-Object { $_.ProcessName -match 'chrome|headless' -and $_.Path -like '*ms-playwright*' }` returns nothing.

- [ ] **Step 7: Commit** `feat(ui): live terminal, run controls and smoke test`
