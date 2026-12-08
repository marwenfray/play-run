import { BROWSERS, type Browser } from '../../../../shared/types'
import { useWorkspace, workspaceStore } from '../../stores'
import { field } from './styles'
import { TagFilter } from './TagFilter'

function parseWorkers(text: string): number | null {
  const value = Math.trunc(Number(text))
  return value >= 1 ? Math.min(value, 64) : null
}

export function RunOptionsForm() {
  const settings = useWorkspace((s) => s.settings)
  const projects = useWorkspace((s) => s.listing?.projects)
  const { setSettings } = workspaceStore.getState()

  const toggle = (project: string, on: boolean) =>
    void setSettings({
      projects: on ? [...settings.projects, project] : settings.projects.filter((p) => p !== project)
    })

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        {projects && projects.length > 0 && (
          <fieldset>
            <legend className="mb-1 text-muted">Projects (none selected runs all)</legend>
            <div className="flex flex-wrap gap-x-3 gap-y-1 py-1">
              {projects.map((project) => (
                <label key={project} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="accent-cue"
                    checked={settings.projects.includes(project)}
                    onChange={(e) => toggle(project, e.target.checked)}
                  />
                  {project}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {projects && projects.length === 0 && (
          <label className="flex flex-col gap-1">
            <span className="text-muted">Browser</span>
            <select
              aria-label="Browser"
              className={field}
              value={settings.browser ?? ''}
              onChange={(e) => void setSettings({ browser: (e.target.value || null) as Browser | null })}
            >
              <option value="">From your config</option>
              {BROWSERS.map((browser) => (
                <option key={browser} value={browser}>
                  {browser}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-muted">Workers</span>
          <input
            className={`${field} w-20`}
            type="number"
            min={1}
            max={64}
            placeholder="Auto"
            value={settings.workers ?? ''}
            onChange={(e) => void setSettings({ workers: parseWorkers(e.target.value) })}
          />
        </label>

        <label className="flex min-w-44 flex-1 flex-col gap-1">
          <span className="text-muted">Only tests matching (grep or @tag)</span>
          <input
            className={field}
            type="text"
            maxLength={500}
            placeholder="All tests"
            value={settings.grep ?? ''}
            onChange={(e) => void setSettings({ grep: e.target.value || null })}
          />
        </label>

        <label className="flex min-w-44 flex-1 flex-col gap-1">
          <span className="text-muted">Exclude tests matching</span>
          <input
            className={field}
            type="text"
            maxLength={500}
            placeholder="Nothing"
            value={settings.grepInvert ?? ''}
            onChange={(e) => void setSettings({ grepInvert: e.target.value || null })}
          />
        </label>

        <label className="flex items-center gap-1.5 py-1">
          <input
            type="checkbox"
            className="accent-cue"
            checked={settings.headed}
            onChange={(e) => void setSettings({ headed: e.target.checked })}
          />
          Show browser (headed)
        </label>
      </div>
      <TagFilter />
    </div>
  )
}
