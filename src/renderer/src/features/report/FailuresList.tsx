import type { FailureEntry } from '../../../../shared/report'
import { reportStore, useReport } from '../../stores'
import { quietButton } from '../run-config/styles'

/** One entry per failed test, each with its own Explain button. */
export function FailuresList({ failed, canExplain }: { failed: FailureEntry[]; canExplain: boolean }) {
  const progress = useReport((s) => s.progress)
  const sending = useReport((s) => s.sending)
  const { requestPreview, showTest, cancel } = reportStore.getState()

  return (
    <nav
      aria-label="Failures"
      className="flex w-64 shrink-0 flex-col overflow-auto border-t border-r border-rule bg-panel"
    >
      <h3 className="px-3 pt-2 pb-1 font-semibold">Failures ({failed.length})</h3>
      <ul className="flex flex-col">
        {failed.map((failure) => {
          const running = progress !== null && sending.includes(failure.testId)
          return (
            <li key={failure.testId} className="flex flex-col gap-1 border-t border-rule px-3 py-2">
              <button
                type="button"
                className="text-left break-words text-fail hover:underline"
                title="Show it in the report"
                onClick={() => showTest(failure.testId)}
              >
                {failure.title}
              </button>
              <p className="text-xs text-muted">
                {running
                  ? 'Explaining…'
                  : failure.explainedBy
                    ? `Explained by ${failure.explainedBy}`
                    : 'Not explained'}
              </p>
              {failure.error && !running && (
                <p className="text-xs break-words text-fail">
                  {failure.explainedBy ? 'Last attempt failed: ' : ''}
                  {failure.error}
                </p>
              )}
              <div className="flex gap-2">
                {running && progress.testId === failure.testId ? (
                  <button type="button" className={quietButton} onClick={() => void cancel()}>
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    className={quietButton}
                    aria-label={`${failure.explainedBy ? 'Explain again' : 'Explain this'}: ${failure.title}`}
                    disabled={!canExplain || progress !== null}
                    onClick={() => void requestPreview(failure.testId)}
                  >
                    {failure.explainedBy ? 'Explain again' : 'Explain this'}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
