import { useWorkspace } from '../../stores'

/** Along the bottom: what the next run would run. The run state is the cue light up top. */
export function StatusBar() {
  const settings = useWorkspace((s) => s.settings)
  const trusted = useWorkspace((s) => Boolean(s.workspace?.trusted))
  const selection = useWorkspace((s) => s.selection)

  let scope = 'Open a folder to begin'
  if (trusted) {
    const picked =
      selection.length === 0
        ? 'No selection: will run all tests'
        : selection.length === 1
          ? `Selected: ${selection[0].file}${selection[0].line === null ? '' : `:${selection[0].line}`}`
          : `Selected ${selection.length} items`
    scope = settings.grep ? `${picked}, matching ${settings.grep}` : picked
  }

  return (
    <footer className="flex shrink-0 items-center gap-3 border-t border-rule bg-panel px-4 py-1 text-xs text-muted">
      <span className="text-muted/70">Next run</span>
      <span className="truncate">{scope}</span>
    </footer>
  )
}
