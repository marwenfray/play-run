import { useEffect, useRef } from 'react'
import { readPosition, restorePosition, type Position } from './reading-position'

/** Opens a test's entry in the report and scrolls to it. */
function scrollToTest(doc: Document, testId: string): void {
  const entry = doc.querySelector<HTMLDetailsElement>(`details[data-test="${CSS.escape(testId)}"]`)
  if (!entry) return
  entry.open = true
  entry.scrollIntoView({ block: 'start' })
}

/** Shows the report, keeping the reading position when the report is updated. */
export function ReportFrame({
  html,
  focus
}: {
  html: string
  focus: { testId: string; seq: number } | null
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  // Kept while a document is loading, in case another update arrives meanwhile.
  const position = useRef<Position | null>(null)
  const loaded = useRef(false)

  useEffect(() => {
    const element = frame.current!
    if (loaded.current && element.contentDocument) {
      position.current = readPosition(element.contentDocument)
    }
    loaded.current = false
    element.onload = () => {
      loaded.current = true
      if (position.current && element.contentDocument) {
        restorePosition(element.contentDocument, position.current)
      }
    }
    element.srcdoc = html
  }, [html])

  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (focus && loaded.current && doc) scrollToTest(doc, focus.testId)
  }, [focus])

  return (
    <iframe
      ref={frame}
      className="min-h-0 w-full flex-1 border-0 border-t border-rule"
      // Scripts, forms and navigation stay blocked. Same origin only lets the app read and
      // restore the position. Never add allow-scripts: together they would undo the sandbox.
      sandbox="allow-same-origin"
      title="Test report"
    />
  )
}
