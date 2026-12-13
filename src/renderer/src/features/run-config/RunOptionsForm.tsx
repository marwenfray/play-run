import { type Browser, type Mode } from '../../../../shared/types'
import { useWorkspace, workspaceStore } from '../../stores'
import { check, checkBox, field, optionLabel, segment, segmented } from './styles'

const MODE_LABELS: [Mode, string][] = [
  ['headless', 'Headless'],
  ['headed', 'Headed'],
  ['ui', 'UI Mode']
]

const BROWSER_LABELS: [Browser, string][] = [
  ['all', 'All'],
  ['chromium', 'Chromium'],
  ['firefox', 'Firefox'],
  ['webkit', 'WebKit']
]

const WORKER_CHOICES = [1, 2, 3, 4, 6, 8, 12, 16]

/** The strip under the top bar: how the tests run. */
export function RunOptionsForm() {
  const settings = useWorkspace((s) => s.settings)
  const projects = useWorkspace((s) => s.listing?.projects)
  const { setSettings } = workspaceStore.getState()

  const toggle = (project: string, on: boolean) =>
    void setSettings({
      projects: on ? [...settings.projects, project] : settings.projects.filter((p) => p !== project)
    })

  // A saved or preset value outside the list stays selectable.
  const choices =
    settings.workers !== null && !WORKER_CHOICES.includes(settings.workers)
      ? [...WORKER_CHOICES, settings.workers].sort((a, b) => a - b)
      : WORKER_CHOICES

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-rule bg-panel px-4 py-2">
      <div className="flex items-center gap-2">
        <span className={optionLabel}>Mode</span>
        <div className={segmented} role="group" aria-label="Mode">
        {MODE_LABELS.map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className={segment}
            aria-pressed={settings.mode === mode}
            title={mode === 'ui' ? "Opens Playwright's own window; the run lasts until you close it" : undefined}
            onClick={() => void setSettings({ mode })}
          >
            {label}
          </button>
        ))}
        </div>
      </div>

      {projects && projects.length > 0 && (
        <fieldset className="flex items-center gap-3">
          <legend className="sr-only">Projects</legend>
          <span className={optionLabel} title="Leave all off to run every project">
            Projects
          </span>
          {projects.map((project) => (
            <label key={project} className={check}>
              <input
                type="checkbox"
                className={checkBox}
                checked={settings.projects.includes(project)}
                onChange={(e) => toggle(project, e.target.checked)}
              />
              {project}
            </label>
          ))}
        </fieldset>
      )}

      {/* Playwright rejects --browser when the config has projects. */}
      {projects && projects.length === 0 && (
        <div className="flex items-center gap-2">
          <span className={optionLabel} title="Click the chosen one again to use your config">
            Browser
          </span>
          <div className={segmented} role="group" aria-label="Browser">
          {BROWSER_LABELS.map(([browser, label]) => (
            <button
              key={browser}
              type="button"
              className={segment}
              aria-pressed={settings.browser === browser}
              onClick={() => void setSettings({ browser: settings.browser === browser ? null : browser })}
            >
              {label}
            </button>
          ))}
          </div>
        </div>
      )}

      <label className="flex items-center gap-2">
        <span className={optionLabel}>Workers</span>
        <select
          aria-label="Workers"
          className={`${field} min-w-20`}
          value={settings.workers ?? ''}
          onChange={(e) => void setSettings({ workers: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">Auto</option>
          {choices.map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
