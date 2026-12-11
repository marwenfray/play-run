import { useWorkspace, workspaceStore } from '../../stores'
import { CommitInput } from './CommitInput'
import { PresetPicker } from './PresetPicker'
import { field, optionLabel } from './styles'

export function EnvironmentBar() {
  const envFile = useWorkspace((s) => s.settings.envFile)
  const baseUrl = useWorkspace((s) => s.settings.baseUrl)
  const envFiles = useWorkspace((s) => s.envFiles)
  const baseUrlVar = useWorkspace((s) => s.baseUrlVar)
  const status = useWorkspace((s) => s.listing?.baseUrlStatus)
  const workspaceId = useWorkspace((s) => s.workspace?.id)
  const { setSettings, setBaseUrlVar } = workspaceStore.getState()
  const missing = envFile !== null && !envFiles.includes(envFile)

  return (
    <div key={workspaceId} className="flex flex-col gap-3">
      <PresetPicker />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className={optionLabel}>Env file</span>
          <select
            aria-label="Env file"
            className={`${field} min-w-36`}
            value={envFile ?? ''}
            onChange={(e) => void setSettings({ envFile: e.target.value || null })}
          >
            <option value="">None</option>
            {envFiles.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {missing && <option value={envFile}>{envFile} (missing)</option>}
          </select>
        </label>
        <CommitInput
          label="Base URL"
          className="min-w-56 flex-1"
          placeholder="From your config"
          value={baseUrl ?? ''}
          onCommit={(text) => setSettings({ baseUrl: text || null })}
          current={() => workspaceStore.getState().settings.baseUrl ?? ''}
        />
        <CommitInput
          label="Base URL variable"
          className="w-40"
          value={baseUrlVar}
          onCommit={(text) => setBaseUrlVar(text)}
          current={() => workspaceStore.getState().baseUrlVar}
        />
      </div>
      {status === 'ignored' && (
        <p className="text-warn" role="status">
          Your config does not use {baseUrlVar}, so the base URL has no effect.
        </p>
      )}
      {status === 'partial' && (
        <p className="text-warn" role="status">
          Some projects set their own base URL.
        </p>
      )}
    </div>
  )
}
