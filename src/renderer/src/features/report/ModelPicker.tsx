import { useEffect } from 'react'
import { modelsStore, useModels } from '../../stores'
import { field } from '../run-config/styles'

const ADD = '__add'

/**
 * Chooses which saved model explains failures; the choice is remembered. The last entry
 * opens Settings to add another.
 */
export function ModelPicker({ disabled }: { disabled: boolean }) {
  const view = useModels((s) => s.view)
  const { setActive, openSettings, load } = modelsStore.getState()
  const models = view?.models ?? []
  const activeId = view?.activeId ?? null

  // Pick up models added or changed since the app started.
  useEffect(() => {
    void load()
  }, [load])

  return (
    <label className="flex items-center gap-2">
      <span className="text-xs text-muted">Model</span>
      <select
        aria-label="Model"
        className={`${field} max-w-64`}
        disabled={disabled}
        value={activeId ?? ''}
        onChange={(e) => {
          if (e.target.value === ADD) void openSettings()
          else if (e.target.value) void setActive(e.target.value)
        }}
      >
        {activeId === null && (
          <option value="" disabled>
            {models.length === 0 ? 'Choose a model: none saved yet' : 'Choose a model'}
          </option>
        )}
        {models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name}
          </option>
        ))}
        <option value={ADD}>Add a model…</option>
      </select>
    </label>
  )
}
