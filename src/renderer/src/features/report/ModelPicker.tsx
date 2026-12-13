import { modelsStore, useModels } from '../../stores'
import { field, quietButton } from '../run-config/styles'

/** Chooses the saved model that explains failures. The choice is remembered. */
export function ModelPicker({ disabled }: { disabled: boolean }) {
  const view = useModels((s) => s.view)
  const { setActive, openSettings } = modelsStore.getState()

  if (!view || view.models.length === 0) {
    return (
      <button type="button" className={quietButton} onClick={() => void openSettings()}>
        Add a model in Settings
      </button>
    )
  }
  return (
    <label className="flex items-center gap-2">
      <span className="text-xs text-muted">Model</span>
      <select
        aria-label="Model"
        className={`${field} max-w-56`}
        disabled={disabled}
        value={view.activeId ?? ''}
        onChange={(e) => void setActive(e.target.value || null)}
      >
        {view.activeId === null && <option value="">Choose a model</option>}
        {view.models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name}
          </option>
        ))}
      </select>
    </label>
  )
}
