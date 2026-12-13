import { useEffect, useRef } from 'react'
import { reportStore, useReport } from '../../stores'
import { primaryButton, quietButton } from '../run-config/styles'

const block =
  'rounded-sm border border-rule bg-bench p-2 font-mono text-xs whitespace-pre-wrap break-words'

/** Shows exactly what will leave this computer, and where to, before it does. */
export function PreviewDialog() {
  const preview = useReport((s) => s.preview)
  const dialog = useRef<HTMLDialogElement>(null)
  const { confirmSend, dismissPreview } = reportStore.getState()

  useEffect(() => {
    if (preview && !dialog.current?.open) dialog.current?.showModal()
    if (!preview && dialog.current?.open) dialog.current.close()
  }, [preview])

  const count = preview?.items.length ?? 0
  return (
    <dialog
      ref={dialog}
      aria-labelledby="preview-title"
      className="m-auto max-h-[85vh] w-[min(46rem,90vw)] flex-col rounded-md border border-rule border-t-2 border-t-cue bg-panel p-0 text-ink shadow-2xl shadow-black/60 backdrop:bg-black/70 open:flex"
      // Escape closes the dialog, which counts as not sending.
      onClose={() => preview && dismissPreview()}
    >
      {preview && (
        <>
          <div className="px-4 pt-3">
            <h2 id="preview-title" className="font-condensed text-lg font-semibold tracking-wide">
              Send {count} {count === 1 ? 'failure' : 'failures'} to be explained?
            </h2>
            <p className="text-muted">
              To <span className="font-mono text-ink">{preview.destination}</span>, using{' '}
              <span className="text-ink">{preview.modelName}</span> (model{' '}
              <span className="font-mono text-ink">{preview.model}</span>). Known secrets are
              replaced, but check the text: this cannot catch everything.
            </p>
            {preview.omitted > 0 && (
              <p className="text-warn">
                {preview.omitted} more failures are over the limit and will not be sent.
              </p>
            )}
          </div>
          <div className="flex min-h-0 flex-col gap-2 overflow-auto px-4 py-3" tabIndex={0}>
            <details>
              <summary className="cursor-pointer text-muted">Instructions to the model</summary>
              <pre className={block}>{preview.system}</pre>
            </details>
            {preview.items.map((item, index) => (
              <details key={item.testId} open={index === 0}>
                <summary className="cursor-pointer break-words">{item.title}</summary>
                <pre className={block}>{item.text}</pre>
              </details>
            ))}
          </div>
          <div className="flex justify-end gap-2 border-t border-rule px-4 py-3">
            <button type="button" className={quietButton} onClick={dismissPreview} autoFocus>
              Don’t send
            </button>
            <button
              type="button"
              className={primaryButton}
              onClick={() => void confirmSend()}
            >
              Send
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}
