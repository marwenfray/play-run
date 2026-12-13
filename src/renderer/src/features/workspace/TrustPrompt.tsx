import { useWorkspace, workspaceStore } from '../../stores'

export function TrustPrompt() {
  const workspace = useWorkspace((s) => s.workspace)
  if (!workspace || workspace.trusted) return null
  return (
    <section className="border-b border-rule border-l-4 border-l-cue bg-panel p-4" aria-labelledby="trust-title">
      <h2 id="trust-title" className="text-base font-semibold">
        Do you trust this folder?
      </h2>
      <p className="mt-1 max-w-prose text-muted">
        Listing and running tests executes the config and test files in{' '}
        <span className="font-mono break-all text-ink">{workspace.rootPath}</span> with your user
        account. Only trust code you know.
      </p>
      <button
        className="mt-3 rounded-sm bg-cue px-3 py-1.5 font-semibold text-on-cue hover:bg-cue-strong"
        onClick={() => void workspaceStore.getState().trust()}
      >
        Trust folder
      </button>
    </section>
  )
}
