# AI models and per-failure explanations: design

## Intent

Today Play Run keeps one language model for failure explanations, set from a
panel on the Report tab, and explains a run's failures all at once. The user wants:

- A **Settings** dialog where they save several models: local ones (Ollama,
  LM Studio) and external APIs (DeepSeek, OpenAI, Anthropic, Gemini and others).
- A **preset list** of common providers and models, so adding one is picking
  from dropdowns instead of typing server URLs and model names.
- On the **Report tab**, a choice of which saved model to use, and an
  **Explain this** button on each failed test that explains that one failure
  on the spot.

## Goals

1. Save, edit and delete any number of models; each has its own server and key.
2. Fill provider, server URL and model name from a preset list, while still
   allowing any model name to be typed.
3. Pick the model to use on the Report tab; the choice is remembered.
4. Explain one failure with **Explain this**, and keep **Explain all failures**.
5. API keys never end up in a git repository, public or private, encrypted or not.

## Non-goals

- Comparing two models' answers side by side.
- Different models for different jobs.
- Streaming answers, chat, or follow-up questions about a failure.
- Syncing models between computers.
- Reading keys from an env file.

## Anti-goals

- A key that is sent to a server other than the one it was saved for.
- A key, or anything derived from it, written inside the opened project, inside
  the Play Run repository, or anywhere else git could pick it up.
- A key reaching the renderer.
- Anything going to a model without a preview (project rule).
- Scripts running inside the report frame.

## Decisions

**Keys stay encrypted, outside every repo (decided by Claude, user agreed,
with the condition in Goal 5).** Models and keys live in Electron's `userData`
folder (`%APPDATA%\Play Run` on Windows), never in the project or the Play
Run repo. The key is encrypted with the system's secret storage, as today. An
env file was considered and dropped: it would hold keys in plain text that the
tests being run can read.

To hold Goal 5:
- The model store is only ever constructed with a path under `userData`. Core
  takes the path from the caller (CLAUDE.md rule), and main is the only caller.
- No IPC channel or core function takes a workspace path for model storage.
- The file names (`models.json` and the old `llm.json`) are added to the
  repo's `.gitignore` as a second guard.
- Tests use temporary folders and fake keys only.

**Explain this lives beside the report, not in it (decided by Claude).** The
report frame is sandboxed without `allow-scripts`, on purpose, so it cannot
hold working buttons. A failures list next to the frame holds them.

**Explain this still previews (decided by Claude).** The project rule says
nothing goes to a model without a preview. Explain this opens the existing
preview dialog for that one failure; sending is one more click.

## What the user sees

### Settings dialog

A **Settings** button at the top right of the app opens a modal dialog. It
replaces the "Explanation settings" panel on the Report tab.

```
┌ Settings ───────────────────────────────────────────┐
│ AI models                              [+ Add model] │
│    DeepSeek Chat      api.deepseek.com · key saved  Edit  Delete │
│    Ollama llama3      localhost:11434               Edit  Delete │
│                                                      │
│ Add model / Edit model                               │
│  Provider  [DeepSeek ▾]     fills the server URL     │
│  Model     [deepseek-chat ▾] or type any name        │
│  Name      [DeepSeek Chat]  defaults to the model    │
│  Server    https://api.deepseek.com                  │
│  API key   [••••••••]  Key saved. Type to replace it.│
│  [Test connection]  [Save]  [Cancel]                 │
└──────────────────────────────────────────────────────┘
```

- **Provider presets:** Anthropic, OpenAI, DeepSeek, Google Gemini, Mistral,
  Groq, OpenRouter, Ollama, LM Studio, and **Custom (OpenAI-compatible)**.
  Anthropic uses the existing Anthropic client; all others use the existing
  OpenAI-compatible client.
- Each preset has a server URL, whether it needs a key, and a short list of
  common model names. The model field is a combo box: the list, or any typed
  name.
- Server URL is editable for every preset except Anthropic (fixed).
- The key field is hidden for presets that need none (Ollama, LM Studio) and
  optional for Custom.
- Changing a saved model's provider or server removes its key, as today.
- **Delete** asks for confirmation and removes the model and its key.
- **Test connection** saves first, then sends the fixed test prompt, as today.
- Model names are checked against each provider's current documentation when
  the preset list is written; they will go stale, which is why typing is
  always allowed.

### Report tab

```
Model [DeepSeek Chat ▾]  [Explain all failures]  3 of 5 explained   Open Playwright report
┌ Failures (5) ───────────┬─ report frame ─────────────────────────┐
│ ✕ login › wrong password│                                        │
│   [Explain this]        │                                        │
│ ✕ search › Berlin       │                                        │
│   Explained by deepseek │                                        │
│   [Explain again]       │                                        │
└─────────────────────────┴────────────────────────────────────────┘
```

- **Model dropdown:** the saved models; the choice is remembered app-wide.
  With no saved models, it shows "Add a model in Settings" and the explain
  buttons are disabled.
- **Failures list:** one entry per failed test, in report order, with its
  title and state: not explained, explaining, explained (with the model name),
  or failed (with the error). Clicking a title scrolls the report frame to
  that test.
- **Explain this:** previews and explains that one failure with the chosen
  model. While it runs, the button reads "Explaining…" and a Stop button shows.
- **Explain again:** the same for an explained failure; the new answer
  replaces the old one.
- **Explain all failures:** unchanged, explains every failure not yet
  explained, with the chosen model.
- One explanation job at a time (the run-level job or one failure).
- The explanation shows in the report as today, and the report reloads when
  it arrives.

## Data

```
ModelProfile = {
  id: string            // random UUID
  name: string          // shown in lists, 1-60 chars, unique (case-insensitive)
  provider: 'anthropic' | 'openai'   // the client to use
  preset: string        // preset id, e.g. 'deepseek', 'ollama', 'custom'
  model: string
  baseUrl: string | null           // null for anthropic
}
ModelsFile = {
  activeId: string | null
  models: ModelProfile[]
  keys: Record<modelId, { boundTo: string; data: string }>
}
```

- Keys are bound to `provider + destination origin`, per model, as today.
- **Migration:** if `models.json` does not exist and `llm.json` does, its one
  setting becomes the first model (with its key, if the binding still
  matches), and it becomes active. `llm.json` is left in place and no longer
  read.
- Limit: 50 models.

## Rules settled after review (Claude's calls)

- **No on/off switch.** The old "Explain failures with a language model"
  checkbox goes away: explanations are available once a model is saved and
  chosen. Nothing is sent without the preview, so the preview stays the gate.
  Migration ignores the old `enabled` value.
- **The 10-failure cap applies only to Explain all failures.** It still sends
  at most 10 and the preview says how many were left out. Explain this works on
  any failure, the 11th included. The list shows every failure.
- **A failed Explain again keeps the old answer.** `analysis.json` stores, per
  test, the last good explanation (if any) and the last error (if any). The
  list and the report show the answer with the error under it; a new good
  answer clears the error.
- Editing or deleting a model while it is explaining stops that job first.

## IPC changes

Replace `llm:getConfig` / `llm:setConfig` with:

- `models:list` returns models (with `hasKey`, never the key), `activeId`,
  `canStoreKey`.
- `models:save(profile, apiKey?)`: creates or updates. An undefined key keeps
  the saved one, null removes it.
- `models:delete(id)`, `models:setActive(id)`.
- `llm:test(modelId)`.
- `llm:preview(runId, testId | null)`: null means all unexplained failures.
- `llm:analyze(runId, digest, testId | null)`: a single test is explained even
  if it already has an answer (Explain again).

The preview carries the model id, and analyze uses the model named in the
previewed digest, so changing the dropdown after the preview cannot send to a
model the user did not see.

The preset list is a constant in `src/shared` so the renderer can show it.

## Left to the builder

- Component and file layout, and the dialog's focus handling (Esc closes,
  focus returns to the Settings button).
- How the failures list scrolls the report frame to a test (for example a
  per-test anchor id in the rendered report and setting the frame's hash).
- Exact wording of empty states and errors, following the existing style.
- The width of the failures list and whether it can be collapsed.
