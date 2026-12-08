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

## Status

Milestones 1 (workspace loader and terminal runner) and 2 (environments and presets)
are done and verified on Windows. macOS, Linux and installer packaging are not
verified yet. LLM failure explanations are Milestone 3.
