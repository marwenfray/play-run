import { useWorkspace, workspaceStore } from '../../stores'

const field = 'rounded border border-rule bg-bench px-2 py-1'

function parseWorkers(text: string): number | null {
  const value = Math.trunc(Number(text))
  return value >= 1 ? Math.min(value, 64) : null
}

export function RunOptionsForm() {
  const options = useWorkspace((s) => s.settings)
  const projects = useWorkspace((s) => s.listing?.projects)
  const { setSettings: setOptions } = workspaceStore.getState()

  const toggle = (project: string, on: boolean) =>
    setOptions({
      projects: on ? [...options.projects, project] : options.projects.filter((p) => p !== project)
    })

  return (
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
                  checked={options.projects.includes(project)}
                  onChange={(e) => toggle(project, e.target.checked)}
                />
                {project}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-muted">Workers</span>
        <input
          className={`${field} w-20`}
          type="number"
          min={1}
          max={64}
          placeholder="Auto"
          value={options.workers ?? ''}
          onChange={(e) => setOptions({ workers: parseWorkers(e.target.value) })}
        />
      </label>

      <label className="flex min-w-56 flex-1 flex-col gap-1">
        <span className="text-muted">Only tests matching (grep or @tag)</span>
        <input
          className={field}
          type="text"
          maxLength={500}
          placeholder="All tests"
          value={options.grep ?? ''}
          onChange={(e) => setOptions({ grep: e.target.value || null })}
        />
      </label>

      <label className="flex items-center gap-1.5 py-1">
        <input
          type="checkbox"
          className="accent-cue"
          checked={options.headed}
          onChange={(e) => setOptions({ headed: e.target.checked })}
        />
        Show browser (headed)
      </label>
    </div>
  )
}
