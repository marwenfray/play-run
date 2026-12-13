import { useWorkspace, workspaceStore } from '../../stores'
import { PresetPicker } from './PresetPicker'
import { field } from './styles'
import { TagFilter } from './TagFilter'

/** Saved presets, and which tests to include or leave out by name or tag. */
export function FilterBar() {
  const settings = useWorkspace((s) => s.settings)
  const workspaceId = useWorkspace((s) => s.workspace?.id)
  const { setSettings } = workspaceStore.getState()

  return (
    <div key={workspaceId} className="flex flex-col gap-3 border-b border-rule bg-panel px-4 pt-1 pb-3">
      <PresetPicker />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-44 flex-1 flex-col gap-1">
          <span className="text-xs text-muted">Only tests matching (grep or @tag)</span>
          <input
            className={`${field} font-mono text-[13px]`}
            type="text"
            maxLength={500}
            placeholder="All tests"
            value={settings.grep ?? ''}
            onChange={(e) => void setSettings({ grep: e.target.value || null })}
          />
        </label>
        <label className="flex min-w-44 flex-1 flex-col gap-1">
          <span className="text-xs text-muted">Exclude tests matching</span>
          <input
            className={`${field} font-mono text-[13px]`}
            type="text"
            maxLength={500}
            placeholder="Nothing"
            value={settings.grepInvert ?? ''}
            onChange={(e) => void setSettings({ grepInvert: e.target.value || null })}
          />
        </label>
      </div>
      <TagFilter />
    </div>
  )
}
