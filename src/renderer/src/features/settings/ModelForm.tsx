import { useId, useState } from 'react'
import { MODEL_PRESETS, presetById } from '../../../../shared/model-presets'
import type { ModelInput, ModelView } from '../../../../shared/types'
import { modelsStore, useModels } from '../../stores'
import { field, primaryButton, quietButton } from '../run-config/styles'

const label = 'flex flex-col gap-1'

/** Adds a model, or edits a saved one. A saved key is never shown, only replaced or removed. */
export function ModelForm({ saved, canStoreKey }: { saved: ModelView | null; canStoreKey: boolean }) {
  const notice = useModels((s) => s.notice)
  const [presetId, setPresetId] = useState(saved?.preset ?? 'anthropic')
  const [model, setModel] = useState(saved?.model ?? 'claude-opus-5-5')
  const [name, setName] = useState(saved?.name ?? '')
  const [baseUrl, setBaseUrl] = useState(saved?.baseUrl ?? '')
  // Kept here only until saved; the saved key never comes back.
  const [key, setKey] = useState('')
  const suggestions = useId()
  const { save, saveAndTest, edit } = modelsStore.getState()

  const preset = presetById(presetId) ?? MODEL_PRESETS[0]
  const input: ModelInput = {
    id: saved?.id ?? null,
    name,
    preset: preset.id,
    provider: preset.provider,
    model: model.trim(),
    baseUrl: preset.provider === 'openai' ? baseUrl.trim() : null
  }
  const apiKey = key.trim() || undefined
  // Mirrors the main process rule: a key is only kept for the server it was saved for.
  const losesKey =
    saved?.hasKey === true &&
    (input.provider !== saved.provider || input.baseUrl !== saved.baseUrl)

  const choosePreset = (id: string) => {
    const next = presetById(id)
    if (!next) return
    setPresetId(id)
    setBaseUrl(next.baseUrl ?? '')
    setModel(next.models[0] ?? '')
  }

  return (
    <form
      aria-label="Model"
      className="flex flex-col gap-3 border-t border-rule pt-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save(input, apiKey).then((id) => id && setKey(''))
      }}
    >
      <h3 className="font-condensed text-[15px] font-semibold tracking-wide">{saved ? `Edit ${saved.name}` : 'Add a model'}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={label}>
          <span className="text-xs text-muted">Provider</span>
          <select
            className={field}
            value={preset.id}
            onChange={(e) => choosePreset(e.target.value)}
          >
            {MODEL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          <span className="text-xs text-muted">Model</span>
          <input
            className={`${field} font-mono`}
            list={suggestions}
            maxLength={100}
            placeholder={preset.models.length ? 'Pick or type a model' : 'Type the model name'}
            value={model}
            onChange={(e) => setModel(e.target.value)}
          />
          <datalist id={suggestions}>
            {preset.models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </label>
        <label className={label}>
          <span className="text-xs text-muted">Name</span>
          <input
            className={field}
            maxLength={60}
            placeholder={model.trim() || 'Shown in the model list'}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {preset.provider === 'openai' && (
          <label className={label}>
            <span className="text-xs text-muted">Server URL</span>
            <input
              className={`${field} font-mono`}
              placeholder="https://… or http://localhost:…"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </label>
        )}
        {preset.key !== 'none' && (
          <label className={label}>
            <span className="text-xs text-muted">
              API key{preset.key === 'optional' ? ' (if the server needs one)' : ''}
            </span>
            <input
              type="password"
              autoComplete="off"
              className={field}
              placeholder={saved?.hasKey && !losesKey ? 'Key saved. Type to replace it.' : ''}
              disabled={!canStoreKey}
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
        )}
      </div>
      {losesKey && <p className="text-warn">Saving removes the saved key: it only works for its own server.</p>}
      {!canStoreKey && (
        <p className="text-muted">This system cannot encrypt secrets, so a key cannot be saved.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={primaryButton}>
          Save
        </button>
        <button
          type="button"
          className={quietButton}
          onClick={() => void saveAndTest(input, apiKey).then(() => setKey(''))}
        >
          Test connection
        </button>
        {saved?.hasKey && (
          <button
            type="button"
            className={quietButton}
            onClick={() => {
              const { id, name, preset, provider, model, baseUrl } = saved
              void save({ id, name, preset, provider, model, baseUrl }, null)
            }}
          >
            Remove key
          </button>
        )}
        <button type="button" className={quietButton} onClick={() => edit(null)}>
          Cancel
        </button>
        <p className="text-pass" role="status">
          {notice}
        </p>
      </div>
    </form>
  )
}
