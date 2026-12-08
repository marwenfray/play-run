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
3. Choose projects, workers, a filter and headed mode, then **Run tests**.

Runs started in Play Run use the `list`, `json` and `html` reporters in place of the
ones in your config. Their results are kept in the app's data folder.

## Status

Milestone 1 (workspace loader and terminal runner) is done and verified on Windows.
macOS, Linux and installer packaging are not verified yet. Environment presets and
LLM failure explanations are Milestones 2 and 3.
