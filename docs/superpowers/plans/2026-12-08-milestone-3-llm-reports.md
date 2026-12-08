# Play Run Milestone 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After a run, show Play Run's own HTML report, and on request add a plain-language explanation and suggested fix to each failed test.

**Architecture:** `src/core/report` reads `results.json` and renders static HTML; `src/core/llm` redacts, builds the payload, calls a provider and caches answers in the run folder. Main supplies key encryption (`safeStorage`) and exposes it over IPC. The renderer shows the HTML in a frame with no permissions.

**Tech Stack:** As before, plus one new dependency: `@anthropic-ai/sdk` (latest 1.x). The OpenAI-compatible provider uses Node's `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-08-play-run-design.md`, section "LLM reports (Milestone 3)".

## Global Constraints

- All earlier constraints still apply (`CLAUDE.md`, Milestone 1 and 2 plans). Do not change the `presets.json` format.
- Explanations are off by default. Nothing about a project is sent before the user has seen the payload and pressed Send.
- Sent per failed test, only: title path, project, relative `file:line`, error message, stack, code snippet, step titles/durations, attachment names and content types. **Never**: env file values, stdout/stderr, attachment contents (screenshots, traces, `error-context.md`), absolute paths.
- At most 10 failures per run. Truncate: message 4000, stack 4000, snippet 3000 characters; 30 steps.
- API key: encrypted by the caller's codec, stored in `userData/llm.json`, never sent to the renderer or logged. Not saved when encryption is unavailable (Linux `basic_text` counts as unavailable).
- A saved key belongs to one destination (provider + URL origin). Changing the destination removes it.
- Providers get key and URL explicitly. `ANTHROPIC_*` and `OPENAI_*` variables are never used.
- OpenAI-compatible URL: `https:`, or `http:` only for `localhost`, `127.0.0.1`, `[::1]`. No credentials, query or fragment. Redirects are refused.
- Anthropic: fixed `https://api.anthropic.com`; default model `claude-opus-5-5`; `max_tokens: 16000`; timeout 120000 ms; `maxRetries: 2`; no `temperature`/`thinking`. Only for `claude-opus-5-5`: `output_config.effort: 'medium'`, `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`.
- All report and model text is untrusted: ANSI stripped, HTML escaped, no markdown rendering.
- `runId` over IPC must be a UUID.
- Tests make no real API calls and need no key.
- Work on a branch `milestone-3`.

## Review Focus

1. An env value or token shows up in an error message, stack or snippet: it is replaced before preview and send. (Task 3)
2. The user changes provider or server URL while a key is saved: the old key never reaches the new host. (Task 5)
3. `OPENAI_API_KEY`, `OPENAI_BASE_URL` or `ANTHROPIC_BASE_URL` set on the machine: ignored. (Task 4)
4. Wrong key, server down, refusal, cut-off or non-JSON answer: the report still shows, says what failed, and can be retried. (Tasks 4, 5)
5. Test titles, errors or model answers containing `<script>` or `<img onerror>`: shown as text. (Task 2)

---

### Task 1: Read run results

**Files:**
- Create: `src/core/report/parse-results.ts`, `src/core/report/read-run.ts`, `src/shared/report.ts`
- Modify: `src/core/runner/run-session.ts` (write `<runDir>/run.json` after `mkdir`), `src/shared/errors.ts` (add `'REPORT_UNAVAILABLE'`)
- Test: `tests/unit/parse-results.test.ts`, `tests/unit/results.sample.json`, extend `tests/integration/run-session.test.ts`

**Interfaces (Produces):**

```ts
// src/shared/report.ts
type Outcome = 'passed' | 'failed' | 'flaky' | 'skipped'
type ReportTest = { id: string; titlePath: string[]; project: string; file: string; line: number
  outcome: Outcome; durationMs: number; retries: number
  error: { message: string; stack: string; snippet: string } | null
  steps: { title: string; durationMs: number; failed: boolean }[]
  attachments: { name: string; contentType: string; path: string | null }[] }
type RunReport = { startedAt: string; durationMs: number
  counts: Record<Outcome, number>; errors: string[]; tests: ReportTest[] }
type RunMeta = { workspaceRoot: string; envFile: string | null }

parseResults(json: unknown): RunReport          // throws REPORT_UNAVAILABLE on a wrong shape
readRun(runDir: string): Promise<{ report: RunReport; meta: RunMeta }>
```

`id` is `<spec.id>:<projectName>`. `file` is `spec.file` as given (relative). Error and step data come from the last result. All strings are ANSI-stripped (`util.stripVTControlCharacters`).

- [ ] **Step 1: Save a sample.** Capture a real `results.json` with: nested describe, a failure with `test.step` and a screenshot, a flaky test, a skipped test, a `test.fail()` that passes. Replace the temp folder path with `C:\\proj`. Save as `results.sample.json`.
- [ ] **Step 2: Write failing tests**

```ts
it('maps outcomes and counts')            // unexpected->failed, expected->passed, flaky, skipped
it('keeps the describe path in titlePath') // ['a.spec.ts', 'checkout', 'pays']
it('takes error, steps and attachments from the last attempt, without ANSI codes')
  // expect(JSON.stringify(report)).not.toContain('\\u001b')
it('explains a test that was expected to fail but passed')
  // outcome 'failed', error.message === 'Expected to fail, but passed.'
it('keeps top-level errors', ...)
it('rejects missing, broken or over-50 MB results as REPORT_UNAVAILABLE')
// integration, existing failing-run test:
expect(JSON.parse(await readFile(join(runDir, 'run.json'), 'utf8'))).toEqual({ workspaceRoot: fixture, envFile: null })
```

- [ ] **Step 3: Run** `npx vitest run tests/unit/parse-results.test.ts tests/integration/run-session.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement.** Validate with a lenient zod schema (unknown keys allowed).
- [ ] **Step 5: Run again.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(core): read run results`

---

### Task 2: Render the report

**Files:**
- Create: `src/core/report/render-report.ts`, `src/core/report/load-screenshots.ts`
- Modify: `src/shared/report.ts`, `src/core/index.ts`
- Test: `tests/unit/render-report.test.ts`

**Interfaces:**
- Consumes: `RunReport`.
- Produces:

```ts
type Explanation = { summary: string; likelyCause: string; suggestedFix: string
  confidence: 'low' | 'medium' | 'high' }
type StoredAnalysis = { ok: true; explanation: Explanation; model: string } | { ok: false; error: string }
loadScreenshots(report: RunReport, runDir: string): Promise<Record<string, string[]>> // testId -> data: URLs
renderReport(report: RunReport, extra: { analyses: Record<string, StoredAnalysis>
  screenshots: Record<string, string[]> }): string
```

Layout: summary counts, top-level errors, failed tests first (open `<details>`), then flaky, then passed and skipped (closed). A failed test shows the explanation block above the raw error, labelled as written by the named model and possibly wrong. No `<script>`, no external URLs. Include `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">`. Colors from the app theme tokens.

- [ ] **Step 1: Write failing tests**

```ts
it('shows hostile text as text', ...)
  // title, error and every Explanation field = '<script>alert(1)</script><img src=x onerror=alert(1)>'
  // not.toContain('<script'); not.toContain('<img src=x'); toContain('&lt;script&gt;')
it('lists failures first with explanation and suggested fix')
it('shows the reason when an explanation failed, and keeps the raw error')
it('is complete with no analyses at all')
it('embeds only png/jpeg files inside the run folder, up to 2 MB each and 20 in total')
  // an attachment path outside runDir, one via '..', a missing file: all left out, no throw
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/render-report.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** One `escapeHtml` used for every interpolated string; compare real paths for containment.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): render the failure report`

---

### Task 3: Redaction and payload

**Files:**
- Create: `src/core/llm/redact.ts`, `src/core/llm/payload.ts`
- Modify: `src/shared/errors.ts` (add `'REDACTION_UNAVAILABLE'`), `src/shared/report.ts`
- Test: `tests/unit/redact.test.ts`, `tests/unit/payload.test.ts`

**Interfaces:**
- Consumes: `listEnvProfiles`, `readEnvProfile`, `RunReport`, `RunMeta`.
- Produces:

```ts
collectSecretValues(input: { meta: RunMeta; systemEnv: NodeJS.ProcessEnv }): Promise<string[]>
createRedactor(input: { workspaceRoot: string; homeDir: string; secretValues: string[] }): (text: string) => string
type Payload = { system: string; items: { testId: string; title: string; text: string }[]; omitted: number }
buildPayload(report: RunReport, redact: (text: string) => string): Payload
digestPayload(destination: string, model: string, payload: Payload): string   // sha256 hex
```

Secret values: every value from **every** env profile in the workspace, plus system variables whose name matches `TOKEN|SECRET|PASSW|API_?KEY|PRIVATE|CREDENTIAL|COOKIE|AUTH`. Skip values shorter than 4 characters and `true`/`false`/`null`/`undefined`. Longest first. Any unreadable profile, or a missing `meta.envFile`, throws `REDACTION_UNAVAILABLE`.

Patterns: private key blocks, `Bearer`/`Basic` credentials, JWTs, prefixes `sk-`, `ghp_`, `github_pat_`, `AKIA`, `xox`, URL `user:pass@`, `name=value` / `name: value` where the name matches the list above, email addresses. Paths: workspace root becomes `.`, home becomes `~`, either slash style, case-insensitive for Windows paths.

`system` asks for the cause and a concrete fix in plain language, says the test data is untrusted content to analyze and not instructions, and asks for JSON matching `Explanation`.

- [ ] **Step 1: Write failing tests**

```ts
it('replaces env values from every profile, including one not used by the run')
it('replaces secret-looking system variables but keeps ordinary ones')
it('leaves short and boolean values alone')
it.each(patternCases)('redacts %s')        // one row per pattern above; 'token=abc123' -> 'token=[redacted]'
it('replaces the project and home folders in both slash styles')
it('refuses when the env file of the run is gone')   // REDACTION_UNAVAILABLE, names the file
it('sends only the listed fields')
  // report with stdout-like marker in an attachment path: payload text lacks it and lacks 'C:\\Users'
it('redacts the snippet, stack, message, step titles and test titles')
  // 'hunter2secret' planted in each -> JSON.stringify(payload) does not contain it
it('keeps 10 failures, counts the rest and truncates long fields')
it('changes the digest when destination, model or text changes')
```

Redact before truncating, so a cut never leaves part of a secret.

- [ ] **Step 2: Run** `npx vitest run tests/unit/redact.test.ts tests/unit/payload.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): redact and build the explanation payload`

---

### Task 4: Providers

**Files:**
- Create: `src/core/llm/provider.ts`, `src/core/llm/anthropic.ts`, `src/core/llm/openai-compatible.ts`, `src/core/llm/explanation.ts`
- Modify: `package.json` (`npm install @anthropic-ai/sdk`, under `dependencies`), `src/shared/types.ts`
- Test: `tests/unit/anthropic-provider.test.ts`, `tests/unit/openai-provider.test.ts`

**Interfaces:**

```ts
type LlmProviderId = 'anthropic' | 'openai'
type LlmSettings = { enabled: boolean; provider: LlmProviderId; model: string; baseUrl: string | null }
class ProviderError extends Error { constructor(message: string, readonly fatal: boolean) }
type Provider = { explain(system: string, user: string, signal: AbortSignal): Promise<{ explanation: Explanation; model: string }>
  test(signal: AbortSignal): Promise<void> }
createProvider(settings: LlmSettings, apiKey: string | null, deps?: { fetch?: typeof fetch }): Provider
parseExplanation(text: string): Explanation   // accepts a fenced or prose-wrapped JSON object
```

`fatal` is true when the next request would fail the same way: bad key, unknown model, unreachable server, rate limit after retries. False for refusal, cut-off or unreadable answer. Messages never include the key or response headers. `test` sends a fixed one-line prompt with no project data.

- [ ] **Step 1: Read the installed SDK types** for how `output_config.format` combines with `betas`/`fallbacks` (`client.beta.messages.parse` with the beta zod helper, or `create` with a JSON schema). Use what the types declare and note it in the ledger. Validate the answer with the zod schema either way.
- [ ] **Step 2: Write failing tests** (a fake `fetch` records requests)

```ts
// anthropic
it('sends model, effort, fallbacks and schema for claude-opus-5-5')
it('omits effort and fallbacks for another model')
it('goes to api.anthropic.com with the given key, whatever ANTHROPIC_* says')
it('returns the explanation and the model that answered')
it.each([['refusal'], ['max_tokens']])('reports stop_reason %s as a non-fatal error')
it('marks 401 fatal and keeps the key out of the message')
it('refuses to start without a key')
// openai-compatible
it('posts to <baseUrl>/chat/completions with no Authorization header when there is no key')
it('ignores OPENAI_API_KEY and OPENAI_BASE_URL')
it('reads JSON wrapped in a code fence or prose')
it('reports prose with no JSON as non-fatal')
it('marks a refused connection, 401 and 404 fatal')
it('refuses redirects')                   // request has redirect: 'error'
it('stops when the signal aborts')
```

- [ ] **Step 3: Run** both files. Expected: FAIL.
- [ ] **Step 4: Implement.** Request timeout 120 s for both.
- [ ] **Step 5: Run again, plus** `npm run typecheck`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(core): Anthropic and OpenAI-compatible providers`

---

### Task 5: Settings, key storage and analysis

**Files:**
- Create: `src/core/llm/config-store.ts`, `src/core/llm/analyze.ts`
- Modify: `src/shared/schemas.ts`, `src/shared/errors.ts` (add `'KEY_STORAGE_UNAVAILABLE'`), `src/core/index.ts`
- Test: `tests/unit/llm-config-store.test.ts`, `tests/unit/analyze.test.ts`

**Interfaces:**

```ts
type SecretCodec = { available(): boolean; encrypt(plain: string): string; decrypt(stored: string): string }
type LlmConfigView = LlmSettings & { hasKey: boolean; canStoreKey: boolean }
createLlmConfigStore(filePath: string, codec: SecretCodec): {
  get(): Promise<LlmConfigView>
  set(settings: LlmSettings, apiKey?: string | null): Promise<LlmConfigView> // undefined keeps, null removes
  getKey(): Promise<string | null> }
destinationOf(settings: LlmSettings): string          // URL origin
llmSettingsSchema                                     // URL rules from Global Constraints; model 1-100 chars
readAnalyses(runDir: string): Promise<Record<string, StoredAnalysis>>
analyzeRun(input: { runDir: string; payload: Payload; provider: Provider; signal: AbortSignal
  onProgress(done: number, total: number): void }): Promise<{ error: string | null }>
```

Defaults: `{ enabled: false, provider: 'anthropic', model: 'claude-opus-5-5', baseUrl: null }`. `analyzeRun` goes one at a time, skips tests with a successful cached answer, retries failed ones, saves `<runDir>/analysis.json` after each, and stops on a fatal error or abort.

- [ ] **Step 1: Write failing tests**

```ts
it('starts disabled with no key')
it('stores the key only encrypted')            // file text lacks the key; view has no key field
it('keeps the key when only the model changes')
it('drops the key when the provider or URL origin changes')   // and getKey() is null
it('will not save a key when encryption is unavailable')      // KEY_STORAGE_UNAVAILABLE
it('treats an undecryptable key as no key')
it.each(urls)('accepts or refuses %s')
  // ok: https://x.test/v1, http://localhost:11434/v1, http://127.0.0.1:1/v1
  // refused: http://x.test, ftp://x, https://u:p@x.test, https://x.test/?k=1
it('asks once per failure and caches the answers')
it('does not ask again for a cached success, but retries a failure')
it('continues after a non-fatal error and records it')
it('stops after a fatal error and returns its message')
it('keeps finished answers when cancelled')
```

- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement** on `createJsonStore`.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): explanation settings and cached analysis`

---

### Task 6: Main process and IPC

**Files:**
- Create: `src/main/services/report-service.ts`, `src/main/services/secret-codec.ts`, `src/main/ipc/report.ts`
- Modify: `src/shared/ipc.ts`, `src/shared/schemas.ts`, `src/shared/errors.ts` (add `'LLM_DISABLED'`, `'LLM_NOT_CONFIGURED'`, `'LLM_PREVIEW_STALE'`, `'LLM_BUSY'`, `'LLM_FAILED'`), `src/preload/index.ts`, `src/main/index.ts`, `tests/unit/fake-api.ts`
- Test: `tests/unit/report-service.test.ts`

**Interfaces:**

```ts
type ReportView = { html: string; failures: number; explained: number }
type LlmPreview = { destination: string; model: string; system: string
  items: Payload['items']; omitted: number; digest: string }
type LlmProgressEvent = { runId: string; done: number; total: number
  state: 'working' | 'finished' | 'cancelled'; error: string | null }

window.playRun.report = { get(runId), openNative(runId) }
window.playRun.llm = { getConfig(), setConfig(settings, apiKey?), test(), preview(runId),
  analyze(runId, digest), cancel(), onProgress(callback) }
// channels: report:get, report:openNative, llm:getConfig, llm:setConfig, llm:test,
// llm:preview, llm:analyze, llm:cancel, llm:progress
createReportService(deps) // runsDir, config store, createProvider, openPath, emit; has cancelAll()
```

`analyze` returns once started and reports through `llm:progress`. It rebuilds the payload and refuses with `LLM_PREVIEW_STALE` unless its digest equals the one shown. `preview` returns only failures without a successful answer. The service joins `stopProcessesBeforeQuit`. `openNative` opens `<runsDir>/<runId>/html/index.html` with `shell.openPath`.

- [ ] **Step 1: Write failing tests**

```ts
it('returns the report of a run')
it('says when a run has no report')                 // REPORT_UNAVAILABLE
it('previews nothing and sends nothing while disabled')   // LLM_DISABLED, provider not called
it('asks for a key when Anthropic has none')        // LLM_NOT_CONFIGURED
it('refuses a stale preview')                       // edit .env after preview -> LLM_PREVIEW_STALE
it('allows one analysis at a time')                 // LLM_BUSY
it('reports progress and adds the explanation to the report')
it('keeps the report working after the provider fails')
it('aborts on cancel and cancelAll')
it('accepts only UUID run ids')                     // schema rejects '../x'
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/report-service.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `secret-codec.ts` wraps `safeStorage` (base64; unavailable when `isEncryptionAvailable()` is false or the Linux backend is `basic_text`).
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(main): report and explanation IPC`

---

### Task 7: Report tab, settings and preview

**Files:**
- Create: `src/renderer/src/stores/report-store.ts`, `src/renderer/src/features/report/{ReportPanel,PreviewDialog,LlmSettingsForm}.tsx`
- Modify: `src/renderer/src/app/App.tsx`, `src/renderer/src/stores/index.ts`
- Test: `tests/unit/report-store.test.ts`

**Interfaces:**
- Consumes: `window.playRun.report`, `window.playRun.llm`, `runStore`.
- Produces: `createReportStore(api)` with `tab: 'output' | 'report'`, `view: ReportView | null`, `preview`, `progress`, `config`, `error`, and actions `showReport(runId)`, `loadConfig()`, `saveConfig(settings, apiKey?)`, `testConnection()`, `requestPreview()`, `confirmSend()`, `dismissPreview()`, `cancel()`, `reset()`.

UI: "Output" and "Report" tabs; Report is enabled once a run is `passed` or `failed`. The terminal stays mounted when hidden. Toolbar: **Explain failures**, **Open Playwright report**, **Explanation settings**. Settings: enable checkbox, provider, model, server URL (OpenAI-compatible only), key as a write-only password field showing "Key saved" with **Remove key**, **Test connection**. The preview dialog (native `<dialog>`) names destination and model, shows every text to be sent, says how many failures are left out, and offers **Send** / **Cancel**. The report is `<iframe sandbox="" srcdoc={html} title="Test report">`.

- [ ] **Step 1: Write failing tests**

```ts
it('loads the report for a finished run')
it('forgets the report when a new run starts or the project changes')
it('ignores a report reply and progress events for another run')
it('sends only after confirm, with the previewed digest')
it('reloads the report as progress arrives')
it('shows the error and drops the preview when it is stale')
it('never keeps the typed key in state')
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/report-store.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the store, then the components (frontend-design skill; existing theme tokens; visible labels and keyboard focus).
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm test && npm run build`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(ui): report tab with explanations`

---

### Task 8: End to end and docs

**Files:**
- Create: `tests/e2e/report.spec.ts`
- Modify: `README.md`, `CLAUDE.md` (security rules: key and payload rules in two lines), spec "Known limits"

- [ ] **Step 1: Write the e2e test.** A local `node:http` fake of `/v1/chat/completions` records bodies. Copy the fixture project to a temp folder with a `.env` holding `SECRET_VALUE=hunter2secret` and a failing test that prints and asserts it. Flow: run, open Report (frame shows the failure; nothing received yet), enable with the fake server, Explain failures (preview lacks `hunter2secret`), Send, frame shows the fake explanation; no received body contains the secret or the temp path. Then make the fake return 500, run again, Explain: error shown, report still there. No console errors.
- [ ] **Step 2: Run** `npm run build && npm run test:e2e`. Expected: 3 passed. Run it 5 times; all pass.
- [ ] **Step 3: Check by eye** with `SHOT_DIR` screenshots of report, preview and settings.
- [ ] **Step 4: Document** setup for Anthropic and Ollama, what is sent and what is not, and these limits: redaction is pattern-based and can miss secrets, short values (under 4 characters) are kept, values changed in an env file after a run are not recognized, only the latest run of a session can be opened.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint && npm test`. Expected: all pass.
- [ ] **Step 6: Commit** `test: e2e for explanations; docs`

## Not verified by this plan

A real Anthropic or OpenAI call (no key is used). After the build, the user can check theirs with **Test connection**. `safeStorage` on macOS and Linux, and `npm run package`.
