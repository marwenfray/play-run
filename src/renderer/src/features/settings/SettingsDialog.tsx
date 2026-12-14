import { useEffect, useRef } from 'react'
import type { ModelView } from '../../../../shared/types'
import { modelsStore, themeStore, useModels, useTheme } from '../../stores'
import { check, checkBox, quietButton } from '../run-config/styles'

import { ModelForm } from './ModelForm'

/** Where a model sends data, in words: "this computer" for a local server. */
function hostOf(model: ModelView): string {
  if (model.provider === 'anthropic') return 'api.anthropic.com'
  try {
    const url = new URL(model.baseUrl ?? '')
    return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? 'this computer' : url.host
  } catch {
    return ''
  }
}

export function SettingsDialog() {
  const open = useModels((s) => s.open)
  const view = useModels((s) => s.view)
  const editingId = useModels((s) => s.editingId)
  const error = useModels((s) => s.error)
  const theme = useTheme((s) => s.theme)
  const dialog = useRef<HTMLDialogElement>(null)
  const { closeSettings, edit, remove } = modelsStore.getState()

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    if (!open && dialog.current?.open) dialog.current.close()
  }, [open])

  const editing = view?.models.find((m) => m.id === editingId) ?? null

  return (
    <dialog
      ref={dialog}
      aria-labelledby="settings-title"
      className="m-auto max-h-[85vh] w-[min(44rem,92vw)] flex-col rounded-lg border border-rule bg-bench p-0 text-ink shadow-2xl shadow-black/30 backdrop:bg-black/50 open:flex"
      // Escape closes it too; the browser returns focus to the Settings button.
      onClose={() => open && closeSettings()}
    >
      <div className="flex items-center gap-2 border-b border-rule px-4 py-3">
        <h2 id="settings-title" className="font-condensed text-lg font-semibold">
          Settings
        </h2>
        <span className="flex-1" />
        <button type="button" className={quietButton} onClick={closeSettings}>
          Close
        </button>
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-auto px-4 py-3">
        <div className="flex items-center gap-3 border-b border-rule pb-3">
          <h3 className="font-condensed text-[15px] font-semibold">Theme</h3>
          {/* Light and dark are the sun and moon by the tabs; this only follows Windows. */}
          <label className={check}>
            <input
              type="checkbox"
              className={checkBox}
              checked={theme === 'system'}
              onChange={(e) => {
                const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
                themeStore.getState().setTheme(e.target.checked ? 'system' : dark ? 'dark' : 'light')
              }}
            />
            Same as Windows
          </label>
        </div>
        <div className="flex items-center gap-2">
          <h3 className="font-condensed text-[15px] font-semibold">AI models</h3>
          <span className="flex-1" />
          <button
            type="button"
            className={quietButton}
            disabled={editingId === 'new'}
            onClick={() => edit('new')}
          >
            Add model
          </button>
        </div>
        <p className="text-muted">
          Used to explain failed tests. Models and keys are saved on this computer only, in the
          app's data folder, never in your project.
        </p>
        {view && view.models.length === 0 && editingId !== 'new' && (
          <p className="text-muted">No models yet. Add one to explain failures.</p>
        )}
        {view && view.models.length > 0 && (
          <ul aria-label="Saved models" className="flex flex-col divide-y divide-rule rounded border border-rule bg-bench">
            {view.models.map((model) => (
              <li key={model.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{model.name}</p>
                  <p className="truncate text-muted">
                    <span className="font-mono text-xs text-ink/80">{model.model}</span>, {hostOf(model)}
                    {model.hasKey ? ', key saved' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className={quietButton}
                  aria-label={`Edit ${model.name}`}
                  onClick={() => edit(model.id)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={quietButton}
                  aria-label={`Delete ${model.name}`}
                  onClick={() => {
                    if (window.confirm(`Delete the model "${model.name}" and its key?`)) {
                      void remove(model.id)
                    }
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="whitespace-pre-wrap text-fail" role="alert">
            {error}
          </p>
        )}
        {view && (editingId === 'new' || editing) && (
          // Keyed, so switching models starts the form from that model's values.
          <ModelForm key={editingId} saved={editing} canStoreKey={view.canStoreKey} />
        )}
      </div>
    </dialog>
  )
}
