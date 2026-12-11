import { useEffect, useState } from 'react'
import { useWorkspace, workspaceStore } from '../../stores'
import { field, optionLabel, quietButton } from './styles'

export function PresetPicker() {
  const presets = useWorkspace((s) => s.presets)
  const selectedId = useWorkspace((s) => s.selectedPresetId)
  const selected = presets.find((p) => p.id === selectedId)
  const [name, setName] = useState('')
  const { selectPreset, savePreset, deletePreset } = workspaceStore.getState()

  // Offer the selected name, so saving again updates that preset.
  useEffect(() => {
    if (selected) setName(selected.name)
  }, [selected])

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1">
        <span className={optionLabel}>Preset</span>
        <select
          aria-label="Preset"
          className={`${field} min-w-36`}
          value={selectedId ?? ''}
          onChange={(e) => void selectPreset(e.target.value || null)}
        >
          <option value="">{presets.length > 0 ? 'Not saved' : 'No presets yet'}</option>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </label>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void savePreset(name)
        }}
      >
        <label className="flex flex-col gap-1">
          <span className={optionLabel}>Preset name</span>
          <input
            className={`${field} w-32`}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" className={quietButton} disabled={!name.trim()}>
          Save preset
        </button>
      </form>
      <button
        type="button"
        className={quietButton}
        disabled={!selected}
        onClick={() => {
          if (selected && window.confirm(`Delete the preset "${selected.name}"?`)) {
            setName('')
            void deletePreset(selected.id)
          }
        }}
      >
        Delete preset
      </button>
    </div>
  )
}
