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
      className="flex w-72 shrink-0 flex-col overflow-auto border-r border-rule bg-panel"
    >
      <h3 className="flex items-baseline gap-2 px-4 pt-3 pb-2 font-condensed text-[13px] font-semibold tracking-wide text-muted">
        Failures
        <span className="text-fail tabular-nums">{failed.length}</span>
      </h3>
      <ul className="flex flex-col">
        {failed.map((failure) => {
          const running = progress !== null && sending.includes(failure.testId)
          return (
            <li
              key={failure.testId}
              className={`flex flex-col gap-1.5 border-t border-l-2 border-t-rule px-4 py-3 ${
                running ? 'border-l-pass' : 'border-l-fail'
              }`}
            >
              <button
                type="button"
                className="text-left font-mono text-[12.5px] break-words text-ink hover:text-cue"
                title="Show it in the report"
                onClick={() => showTest(failure.testId)}
              >
                {failure.title}
              </button>
              <p className={`text-xs ${running ? 'text-pass' : 'text-muted'}`}>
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
              <div className="flex gap-2 pt-0.5">
                {running && progress.testId === failure.testId ? (
                  <button type="button" className={`${quietButton} text-xs`} onClick={() => void cancel()}>
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`${quietButton} text-xs`}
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
