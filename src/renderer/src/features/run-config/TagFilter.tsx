import type { SuiteNode } from '../../../../shared/types'
import { useWorkspace, workspaceStore } from '../../stores'

function collectTags(suites: SuiteNode[], tags = new Set<string>()): Set<string> {
  for (const suite of suites) {
    for (const test of suite.tests) for (const tag of test.tags) tags.add(`@${tag}`)
    collectTags(suite.suites, tags)
  }
  return tags
}

/** One click puts a tag from the project into the filter. */
export function TagFilter() {
  const suites = useWorkspace((s) => s.listing?.suites)
  const grep = useWorkspace((s) => s.settings.grep)
  const tags = [...collectTags(suites ?? [])].sort()
  if (tags.length === 0) return null

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tags">
      {tags.map((tag) => (
        <button
          key={tag}
          type="button"
          className="rounded-full border border-rule px-2.5 py-0.5 text-xs hover:border-muted aria-pressed:border-cue aria-pressed:text-cue"
          aria-pressed={grep === tag}
          onClick={() =>
            void workspaceStore.getState().setSettings({ grep: grep === tag ? null : tag })
          }
        >
          {tag}
        </button>
      ))}
    </div>
  )
}
