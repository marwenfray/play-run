# Play Run: design

Status: approved in conversation on 2026-12-08.

## Intent

A standalone cross-platform desktop test runner for Playwright. It opens any local
Playwright project, runs it with chosen settings, streams the output, and explains
failures with an LLM. The runner logic must be reusable by a CLI or an MCP server
without refactoring.

## Goals

- Open a local project, detect its Playwright config, list projects and suites.
- Configure runs: base URL, `.env` profile, browser, workers, headed, grep/tags.
- Stream colored output live; show status; cancel the whole process tree reliably.
- Persist recent workspaces and environment presets under Electron `userData`.
- Show an HTML report with plain-language failure explanations and suggested fixes.

## Non-goals (MVP)

- Editing or recording tests.
- Interactive terminal input.
- Running several test runs at once.
- Changing files in the target project.

## Anti-goals

- Leaving browser or node processes behind after cancel or quit.
- Sending project data to an LLM without the user opting in.
- A report that is unusable when the LLM call fails.

## Constraints

- Electron: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
  typed `contextBridge` preload, strict CSP.
- `src/core/` has no Electron or UI imports.
- Electron, Vite, React, TypeScript, Tailwind CSS, `xterm.js`.
- Windows, macOS, Linux. Only Windows can be verified on the development machine.

## Approaches

| Question | Chosen | Rejected, and why |
|---|---|---|
| Build tool | `electron-vite` + `electron-builder` | Electron Forge: more setup for the same three targets |
| Process | `child_process` with forced color | `node-pty`: merges stdout/stderr and needs native binaries |
| Report | Own HTML generated from JSON results, linking to the native report | Patching Playwright's compiled report: breaks on upgrades |
| Base URL | Environment variable (default name `BASE_URL`) that the config reads | Wrapper config: writes into the project, path edge cases |

## Architecture

```
src/core/      workspace, runner, config, report, llm   -> imports src/shared only
src/shared/    IPC channels, zod schemas, types         -> imports nothing internal
src/main/      window, IPC handlers, Electron services  -> core, shared
src/preload/   window.playRun                           -> shared
src/renderer/  React UI                                 -> shared
```

`core` receives storage paths and secret access from its caller.

## Running tests

- Start the project's own `@playwright/test/cli.js` with `node` and an argument
  array, never through a shell.
- Pass `--reporter=list,json,html` and write results to `userData/runs/<runId>/`.
  This replaces the config's reporters for runs started in the app.
- Cancel: interrupt, then force-kill the process tree after a timeout.

## Known limits

- With config projects, the browser is chosen by choosing a project; `--browser`
  applies only when there are none. (From prior knowledge; `--browser` is not in the
  current `test` CLI docs. Verify in Milestone 2.)
- Headed mode can be forced; `headless: false` in a config cannot be overridden.
- Listing tests executes project code, so a folder must be trusted first.
- On Windows, cancel force-kills at once, so a cancelled run has no report.
- A window reload keeps control of the run but not its earlier output.
- macOS/Linux: Node installed by a version manager may not be found when the app is
  launched from the desktop. To be fixed and tested on those platforms.
- The base URL variable only has an effect if the config reads it; the app warns.
- Redaction before an LLM call is pattern-based: it can miss secrets, keeps values
  under 4 characters, and does not know values changed after the run.
- Only the latest run's report can be opened in the app.

## IPC contract

`invoke` requests return `{ ok: true, data } | { ok: false, error: { code, message } }`.

| Channel | Input -> output | Milestone |
|---|---|---|
| `workspace:pick` | none -> `Workspace \| null` | 1 |
| `workspace:openRecent` | `{ id }` -> `Workspace` | 1 |
| `workspace:listRecent` | none -> `RecentWorkspace[]` | 1 |
| `workspace:trust` | `{ id }` -> `Workspace` | 1 |
| `workspace:listTests` | `{ id }` -> `TestListing` | 1 |
| `run:start` | `{ workspaceId, options }` -> `{ runId }` | 1 |
| `run:cancel` | `{ runId }` -> `void` | 1 |
| `run:getActive` | none -> `{ runId, status } \| null` | 1 |
| `preset:list` / `save` / `delete` | preset data | 2 |
| `env:listProfiles` | `{ workspaceId }` -> file names only | 2 |
| `report:get` / `report:openNative` | `{ runId }` | 3 |
| `llm:getConfig` / `setConfig` / `test` | settings; key is write-only | 3 |
| `llm:preview` / `llm:analyze` | `{ runId }` | 3 |

Events (main -> renderer): `run:output`, `run:status`, `llm:progress`.

Main validates the sender and every payload. The renderer names folders by id, never
by path.

## LLM reports (Milestone 3)

- Providers: Anthropic, and OpenAI-compatible (covers Ollama's endpoint).
- Input per failed test: error, stack, code snippet, steps, trace and screenshot
  metadata. `.env` values are never sent.
- Off by default; secrets redacted; payload preview; results cached per run.
- LLM output is escaped; the report renders in a sandboxed frame.
- API keys are encrypted with Electron `safeStorage`.

Approved on 2026-12-08 with the Milestone 3 plan:

- Anthropic goes through `@anthropic-ai/sdk`, default model `claude-opus-5-5` with
  server-side refusal fallbacks. OpenAI-compatible uses `fetch`; plain `http` only
  to this computer.
- Not sent: stdout/stderr, screenshot or trace contents, page snapshots
  (`error-context`), absolute paths. At most 10 failures per run.
- Redaction removes values from every env file in the project, secret-looking system
  variables and common token patterns. It is best effort; the preview is the check.
- Sending needs a preview first; if the payload changes, preview again. A saved key
  is removed when the provider or server changes.
- The report has no scripts. Screenshots show in it locally.
- Its frame allows `allow-same-origin` only (approved after Milestone 3), so the app
  can keep the reading position across updates. It must never allow scripts.
- Extra IPC: `llm:cancel`; `llm:analyze` also takes the preview digest.

## Environments and presets (Milestone 2)

Approved on 2026-12-08 with the Milestone 2 plan.

- A **preset** is the whole run form under a name: env file, base URL, projects or
  browser, workers, headed, grep and grep-invert. Presets belong to one workspace.
- The last used form is restored when a workspace is reopened.
- **Env profiles** are the `.env` and `.env.*` files in the workspace root. Only their
  names reach the renderer. Later wins: system environment, env file, base URL field,
  then Play Run's own reporter variables.
- The env file and base URL apply to listing as well as running.
- The base URL variable name is set per workspace (default `BASE_URL`). Listing
  reports whether projects actually picked the value up.
- `--browser` is offered only when the config has no projects; Playwright rejects it
  otherwise (checked on 1.65).
- Env files are parsed with Node's `util.parseEnv`, so `dotenv` is not needed.

IPC: `preset:list`, `preset:save`, `preset:delete`, `env:listProfiles`,
`settings:update`; `workspace:listTests` also takes the environment.

## Milestones

1. **Scaffold, workspace loader, terminal runner.** Done when the sample project
   runs and cancels on Windows with no leftover browser processes.
2. **Multi-environment config manager.** Done when switching presets changes the
   target environment and survives a restart.
3. **Failure explanations in reports.** Done when a failing test shows an
   explanation and fix, and the report still works if the LLM call fails.

## Left to the builder

Visual design within Tailwind, component breakdown, prompt wording, redaction
patterns, and report layout.
