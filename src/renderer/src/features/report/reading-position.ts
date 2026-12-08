/** Which tests are open, and the part at the top of the view. */
export type Position = {
  open: Record<string, boolean>
  anchor: { test: string; part: number; top: number } | null
}

const tests = (doc: Document) => [...doc.querySelectorAll<HTMLDetailsElement>('details[data-test]')]
// The explanation is what changes between updates, so it is never used as the anchor.
const parts = (test: Element) => [...test.children].filter((c) => !c.classList.contains('explain'))

export function readPosition(doc: Document): Position {
  const open: Position['open'] = {}
  let anchor: Position['anchor'] = null
  // At the very top, stay there so a new explanation is seen.
  const scrolled = (doc.scrollingElement?.scrollTop ?? 0) > 0

  for (const test of tests(doc)) {
    const id = test.dataset.test!
    open[id] = test.open
    if (!scrolled || anchor) continue
    const visible = parts(test).findIndex((part) => part.getBoundingClientRect().bottom > 0)
    if (visible !== -1) {
      const { top } = parts(test)[visible].getBoundingClientRect()
      anchor = { test: id, part: visible, top }
    }
  }
  return { open, anchor }
}

export function restorePosition(doc: Document, position: Position): void {
  const all = tests(doc)
  for (const test of all) test.open = position.open[test.dataset.test!] ?? test.open

  const { anchor } = position
  const test = anchor && all.find((t) => t.dataset.test === anchor.test)
  const part = test && parts(test)[anchor.part]
  if (part) doc.defaultView?.scrollBy(0, part.getBoundingClientRect().top - anchor.top)
}
