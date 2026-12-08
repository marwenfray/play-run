# Play Run

A desktop test runner for Playwright projects.

## Requirements

- Node.js 22.12 or later, on your `PATH`
- A Playwright project with `@playwright/test` 1.40 or later installed

## Develop

```powershell
npm install
```

```powershell
npm run dev
```

See `CLAUDE.md` for the other commands and the architecture rules.

## Use

1. **Open folder** and choose a folder that contains a `playwright.config` file.
2. Trust the folder. Listing and running tests executes its code.
3. Choose projects (or a browser), workers, filters and headed mode, then **Run tests**.

## Environments and presets

- **Env file:** any `.env` or `.env.*` file in the project's top folder. Its values
  override your system variables.
- **Base URL:** passed to your config as `BASE_URL` (the name can be changed). Your
  config has to read it:

  ```ts
  use: { baseURL: process.env.BASE_URL }
  ```

- **Presets:** save the whole run form under a name, per project. Your last settings
  are restored when you reopen a project.

Runs started in Play Run use the `list`, `json` and `html` reporters in place of the
ones in your config. Their results are kept in the app's data folder.

## Reports and explanations

After a run, the **Report** tab shows the failures with their errors, steps and
screenshots. **Open Playwright report** opens Playwright's own report in your browser.

**Explain failures** adds a plain-language cause and suggested fix. It is off until you
turn it on in **Explanation settings**:

- **Anthropic:** paste an API key. The default model is `claude-opus-5-5`; if it
  declines a request, Anthropic may answer with another model, which the report names.
  The `ANTHROPIC_API_KEY` variable is not used.
- **Ollama:** choose OpenAI-compatible, server URL `http://localhost:11434/v1`, and a
  model you have pulled. No key is needed.
- **OpenAI or another compatible server:** its `/v1` URL, a model and a key. Plain
  `http` is accepted only for this computer.

Every send starts with a preview of the exact text and where it goes.

| Sent, per failed test (at most 10) | Never sent |
|---|---|
| Test name, project, file and line | Values from your `.env` files |
| Error, stack and code snippet | Console output |
| Step names and timings | Screenshots, traces and page snapshots |
| Attachment names and types | Full folder paths |

Secrets are removed by matching your env files, secret-looking system variables and
common token formats. **This can miss things**, so read the preview:

- A secret written directly in test code in an unusual form is not recognised.
- Values shorter than 4 characters are left in.
- A value changed in an env file after the run is not recognised.
- A value that a page or test transforms (split up, base64, hashed) is not recognised.
- Env files outside the project's top folder are not read.

The API key is encrypted by your operating system and kept in the app's data folder.
Only the latest run can be opened in the app.

## Status

Milestones 1 (workspace loader and terminal runner), 2 (environments and presets) and
3 (reports and explanations) are built and tested on Windows. Explanations have been
tested against a stand-in server only, not a real model. macOS, Linux and installer
packaging are not verified yet.
