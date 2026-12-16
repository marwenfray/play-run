<img src="build/icon.png" alt="Play Run logo" width="96">

# Play Run

A desktop test runner for [Playwright](https://playwright.dev) projects. Open a project,
choose how to run it, watch the output live, and get a plain-language explanation of
what failed.

Built with Electron, TypeScript, React, Tailwind CSS and xterm.js.

> **Status:** early version, built and tested on Windows. See [Status](#status) for what
> has not been verified.

![The Run tab after a run: three worker lanes with passed, failed and flaky tests, and the selected failure's error and code below](docs/screenshots/run-light.png)

Ask an AI model why a test failed, and read the answer beside the error. This one is from
DeepSeek:

![The Report tab: a failed discount test with what happened, the likely cause and a suggested fix, written by the chosen model](docs/screenshots/report-light.png)

<table>
  <tr>
    <td><img src="docs/screenshots/run-dark.png" alt="The same run in the dark theme"></td>
    <td><img src="docs/screenshots/summary-light.png" alt="The Summary tab: counts, elapsed and total test time, and one row per test"></td>
  </tr>
  <tr>
    <td align="center">Dark theme</td>
    <td align="center">The Summary tab</td>
  </tr>
</table>

## Features

- **Works with your project as it is.** Finds your `playwright.config`, lists projects
  and tests, and uses the Playwright version you installed.
- **Run options:** headless, headed or Playwright's UI Mode, projects or browser, workers, and grep or `@tag` filters.
- **Live output** with colors, and a Cancel button that stops the whole process tree.
- **Worker timeline:** see when each test ran, on which worker and for how long, with
  failures marked by pattern as well as colour. A summary of the run and the last result
  beside each test in the list.
- **Presets:** save the run options under a name, per project.
- **Failure report** with errors, steps and screenshots.
- **Optional explanations** of each failure, from any saved AI model: Anthropic, OpenAI,
  DeepSeek, Gemini, Ollama and more, with a preview of everything before it is sent.
- **Light and dark themes**, or follow Windows.

## Requirements

- Node.js 22.12 or later, on your `PATH`
- A Playwright project with `@playwright/test` installed (tested with 1.65)
- Browsers installed for your project, as for any Playwright run

## Getting started

On Windows, download the installer from the
[Releases page](https://github.com/marwenfray/play-run/releases/latest) and run it. It is not
code-signed, so Windows SmartScreen may warn the first time: choose **More info**, then
**Run anyway**.

To run it from source instead, clone this repository, then in its folder:

```powershell
npm install
```

```powershell
npm run dev
```

To build the installer yourself, as `release\Play Run Setup <version>.exe`:

```powershell
npm run package
```

## Using it

1. Select **Open folder** and choose a folder that contains a `playwright.config` file.
2. **Trust the folder.** Listing and running tests executes its code, so only trust
   projects you would run yourself.
3. Under the title, choose the mode, projects (or a browser) and workers. Add filters if you want.
   The title bar sums up these options in words; click it to fold the options away.
4. Optionally pick tests in the list on the left (see below).
5. Select **Run tests**, and **Cancel** to stop.
6. When the run ends, the **Run** tab shows the timeline, **Report** the full report, and
   **Summary** the run in numbers.

Runs started in Play Run use the `list`, `json` and `html` reporters in place of the
ones in your config. Results are kept in the app's data folder, not in your project.

### Picking tests

Click a file or a test in the list to run just that; **Ctrl+click** (Cmd on a Mac) adds
more or removes one. Use the arrow to open a file. **Clear** goes back to running
everything, which is also what happens when nothing is picked. The picks apply to the next
run only: they are not saved, and not part of a preset. Projects, filters and tags still
apply on top of them.

### Run options and presets

- **Mode:** **Headless** and **Headed** show their output on the **Run** tab. **UI Mode** opens
  Playwright's own window, and the run lasts until you close it, so there is usually no
  report afterwards.
- **Browser:** **All**, **Chromium**, **Firefox** or **WebKit**, for projects whose config
  has no `projects`. Select the chosen one again to use your config's browser. When the
  config does have projects, they are shown instead.
- **Workers:** how many tests run at once, or **Auto**.
- **Presets:** save all of these, plus the filters, under a name, per project. Your last
  options are restored when you reopen a project.

The app does not set environment variables or a base URL. Whatever your config reads, such
as a `.env` file loaded with `dotenv`, works as it does on the command line.

### Reports

The title bar shows how the last run went, such as `2 of 6 failed · 2.3 s`, and the test list
marks each file and test with its last result.

The **Run** tab shows the terminal while tests run. When the run ends it shows a timeline:
one lane per worker, each test placed when it started and as wide as it took, so slow tests
and idle workers stand out. Failed tests are hatched and marked ✕, flaky ◐, passed ✓, and
skipped ○, so results do not depend on colour. Retries are joined by a dotted line. Click a
test, or use the arrow keys, to see its error and code; **F** jumps to the next failure. From
there, **Explain this**, **Show in report** and **Run this test**. The terminal output stays
in the **Terminal** drawer under the timeline.

The **Summary** tab shows the counts, the elapsed time and the total test time, and one row per
test; click a test's name to see it on the timeline. The **Report** tab shows failures first,
then flaky, passed and skipped tests.
**Open Playwright report** opens Playwright's own report in your browser. Only the
latest run can be opened in the app, and a cancelled run may have no report.

### Theme

The sun and moon at the right of the tabs switch to the light or dark theme. To follow Windows
instead, tick **Same as Windows** in **Settings**. The report follows the theme; the terminal
and code stay dark in both.

## Failure explanations

A language model can add a likely cause and a suggested fix to a failed test. Nothing is
set up by default.

### Adding models

Select **Settings** at the top right, then **Add model**. Pick a provider: it fills the
server address and suggests model names, and you can type any other model name.

| Provider | What to enter |
|---|---|
| Anthropic, OpenAI, DeepSeek, Google Gemini, Mistral, Groq, OpenRouter | A model and an API key. |
| Ollama, LM Studio (on this computer) | A model you have pulled or loaded. No key. |
| Custom (OpenAI-compatible) | The server's /v1 URL, a model, and a key if it needs one. |

Save as many models as you like; **Test connection** sends a fixed one-word prompt with no
project data.

**Where models and keys are kept:** in the app's data folder on this computer
(%APPDATA%\Play Run on Windows), never in your project or in this repository, so they
cannot be committed or pushed. Each key is encrypted with your operating system's
protection and only ever sent to the server it was saved for: changing a model's provider
or server removes its key.

### Explaining failures

On the **Report** tab, choose one of your saved models in the **Model** list; its last entry,
**Add a model…**, opens Settings. The failures list next to
the report has **Explain this** on each failed test; **Explain all failures** does every
one not explained yet, up to 10 at a time. **Explain again** asks for a new answer; if that
attempt fails, the previous answer stays and the error is shown under it. Click a failure's
name to jump to it in the report. **Explain this** is also under each failed test on the
**Run** tab.

![The same explanation in the dark theme, with the failures list and the Model list](docs/screenshots/report-dark.png)

- Plain http is accepted only for servers on your own computer.
- ANTHROPIC_* and OPENAI_* environment variables are not used.
- With the default Anthropic model, a declined request may be answered by another
  model. The report names the model that answered.
- Hosted providers charge for use. Explanations can be wrong: check them.

### What is sent

Each time, you see the exact text and where it goes, and nothing is sent until you press
**Send**.

![The preview: the server and model, and the full text of the failure, with Don't send and Send buttons](docs/screenshots/preview-light.png)

| Sent, per failed test | Not sent |
|---|---|
| Test name, project, file and line | Values from your `.env` files |
| Error, stack and code snippet | Console output |
| Step names and timings | Screenshots, traces and page snapshots |
| Attachment names and types | Full folder paths |

Secrets and paths are removed by matching, and **matching can miss things**. The code
snippet is your test source, so read the preview. Known gaps:

- Secrets written directly in test code in a form the patterns do not know.
- System variables whose names do not look secret (for example `DB_PASS` or `PWD`).
- Values shorter than 4 characters, or transformed by a page or test (split, base64,
  hashed).
- Values changed in an env file after the run, and env files outside the project's top
  folder.
- Some absolute paths, such as network shares, or Unix paths outside your home and
  project folders.

## Security

- The user interface is sandboxed (`contextIsolation`, no Node access, strict CSP) and
  talks to the main process through a small typed API that validates every request.
- No project code runs before you trust the folder.
- Playwright is started with an argument list, never through a shell.
- The report cannot run scripts.
- API keys are encrypted with your operating system's protection, stored in the app's data
  folder only, never shown to the user interface again, and removed if you change a
  model's provider or server.

Trusting a project gives its code the same access as running it in a terminal.

## Troubleshooting

| Problem | Try |
|---|---|
| "Node.js was not found on your PATH" | Install Node.js 22.12+ and make sure it is on your `PATH`, then restart the app. On macOS and Linux, version managers such as nvm may not be detected when the app is started from the desktop. |
| Playwright not found | Run your project's `npm install`. |
| A new test file is missing from the list | Select **Refresh** above the test list. |
| "Nothing was sent, because secrets could not be removed" | An `.env` file in the project folder is unreadable. Restore it, or run the tests again. |

## Development

| Command | Purpose |
|---|---|
| `npm run dev` | App with hot reload |
| `npm run build` | Production build into `out/` |
| `npm run typecheck` | TypeScript checks |
| `npm run lint` | ESLint, including import boundaries |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Electron end-to-end tests (build first) |
| `npm run package` | Windows installer into `release/` |

Tests use no real API keys and make no calls to a model provider. The one exception is opt-in:
the README screenshots are taken with `tests/e2e/screenshots.spec.ts`, which runs only when
`PLAYRUN_SCREENSHOTS` names an output folder, uses the model saved in the app (close Play Run
first), and makes one paid request to it.

### Architecture

```mermaid
flowchart LR
  renderer["renderer<br/>React UI"] -->|"typed IPC"| preload
  preload --> main["main<br/>Electron"]
  main --> core["core<br/>runner, reports, explanations"]
  core --> pw["Playwright<br/>in your project"]
  core -.-> llm["Model provider<br/>(optional)"]
```

| Folder | Contents |
|---|---|
| `src/core` | The engine. No Electron or UI imports, so a CLI or MCP server can reuse it. |
| `src/shared` | Types, schemas and IPC channel names |
| `src/main` | Window, IPC handlers, key encryption |
| `src/preload` | The `window.playRun` API |
| `src/renderer` | React user interface |

## Status

Workspace loading, running and cancelling, presets, the timeline, reports and
explanations are built and tested on Windows, and the Windows installer builds and starts.

Not yet verified:

- Explanations from providers other than DeepSeek (tests use a stand-in server)
- macOS and Linux, including their packages
- Uninstalling with the Windows installer

## Roadmap

Ideas for what comes next, roughly in order:

- **Run history:** keep past runs, and show how often each test failed and since when.
- **Flaky test detection** across runs, not only within one run's retries.
- **Compare with the last run:** what newly fails, what was fixed, what got slower.
- **Live timeline** that fills in while the tests run.
- **Slowest tests** list, and zoom on the timeline for long runs.
- **Screenshots in the test details**, next to the error.
- **macOS and Linux** checks and installers.

## License

Copyright (c) 2026 marwenfray. All rights reserved. The source is public to view; any other
use needs permission. See [LICENSE](LICENSE).
