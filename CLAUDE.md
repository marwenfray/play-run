# Play Run

Desktop test runner for Playwright (Electron, TypeScript, React, Tailwind, xterm.js).
Design: `docs/superpowers/specs/2026-12-08-play-run-design.md`.

## Commands

These exist once Milestone 1, Task 1 is done. Package manager: npm.

| Command | Purpose |
|---|---|
| `npm run dev` | App with hot reload |
| `npm run build` | Production build into `out/` |
| `npm run typecheck` | All three TypeScript projects |
| `npm run lint` | ESLint, including import boundaries |
| `npm test` | Vitest unit and integration tests |
| `npm run test:e2e` | Electron smoke test (build first) |
| `npm run package` | Installer via electron-builder |

## Architecture boundaries

| Folder | May import |
|---|---|
| `src/core` | `src/shared`, Node. **Never** Electron, React or DOM |
| `src/shared` | `zod` only |
| `src/main` | `core`, `shared`, Electron |
| `src/preload` | `shared` (constants and types), Electron |
| `src/renderer` | `shared`, React. No Node, no Electron |

`core` is the future CLI/MCP surface: export through `src/core/index.ts` and inject
storage paths and secrets from the caller.

## IPC conventions

- Channel names are `domain:action`, defined only in `src/shared/ipc.ts`.
- Requests use `ipcMain.handle` and return `IpcResult<T>`; handlers do not throw
  across the boundary.
- Main checks the sender and validates every payload with zod.
- Preload exposes named functions on `window.playRun`; never expose `ipcRenderer`.
- Event subscriptions return an unsubscribe function.
- The renderer refers to workspaces by id, never by path.

## Security rules

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP.
- Block navigation and new windows.
- Spawn with an argument array, never `shell: true`.
- No project code runs before the user trusts the folder.
- Treat test output and LLM output as untrusted text.
