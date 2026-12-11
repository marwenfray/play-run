import { BROWSERS, type Browser } from '../../../../shared/types'
import { useWorkspace, workspaceStore } from '../../stores'
import { checkPill, field, optionLabel, pill } from './styles'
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
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2.5">
        <div className="flex flex-col gap-1">
          <span className={optionLabel}>Mode</span>
          <div className="flex gap-1" role="group" aria-label="Mode">
            <button
              type="button"
              className={pill}
              aria-pressed={!settings.headed}
              onClick={() => void setSettings({ headed: false })}
            >
              Headless
            </button>
            <button
              type="button"
              className={pill}
              aria-pressed={settings.headed}
              onClick={() => void setSettings({ headed: true })}
            >
              Headed
            </button>
          </div>
        </div>

        {projects && projects.length > 0 && (
          <fieldset className="flex flex-col gap-1">
            <legend className={`${optionLabel} mb-1`} title="Leave all off to run every project">
              Projects
            </legend>
            <div className="flex flex-wrap gap-1">
              {projects.map((project) => (
                <label key={project} className={checkPill}>
                  <input
                    type="checkbox"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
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
          <div className="flex flex-col gap-1">
            <span className={optionLabel}>Browser</span>
            <div className="flex gap-1" role="group" aria-label="Browser">
              <button
                type="button"
                className={pill}
                aria-pressed={settings.browser === null}
                onClick={() => void setSettings({ browser: null })}
              >
                From your config
              </button>
              {BROWSERS.map((browser) => (
                <button
                  key={browser}
                  type="button"
                  className={pill}
                  aria-pressed={settings.browser === browser}
                  onClick={() => void setSettings({ browser: browser as Browser })}
                >
                  {browser}
                </button>
              ))}
            </div>
          </div>
        )}

        <label className="flex flex-col gap-1">
          <span className={optionLabel}>Workers</span>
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
          <span className="text-xs text-muted">Only tests matching (grep or @tag)</span>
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
          <span className="text-xs text-muted">Exclude tests matching</span>
          <input
            className={field}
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
