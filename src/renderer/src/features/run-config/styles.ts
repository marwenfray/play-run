/** Text and select boxes. */
export const field =
  'h-8 rounded border border-rule bg-bench px-2 py-1 text-ink outline-none placeholder:text-muted/70 focus:border-cue'

/** A secondary button: outlined, filled on hover. */
export const quietButton =
  'rounded border border-rule px-3 py-1 hover:border-muted hover:bg-hover'

/** The main button: ink on the page colour. One per view. */
export const primaryButton =
  'rounded bg-cue px-4 py-1 font-semibold text-on-cue hover:bg-cue-strong'

/** The label beside a group of options, in sentence case. */
export const optionLabel = 'text-xs whitespace-nowrap text-muted'

/** One switch in a row where only one can be on. Wrap the row in `segmented`. */
export const segment =
  'px-3 py-1 text-xs whitespace-nowrap text-muted transition-colors hover:text-ink ' +
  'aria-pressed:bg-cue aria-pressed:font-semibold aria-pressed:text-on-cue'

/** The housing of a segmented switch. */
export const segmented =
  'inline-flex divide-x divide-rule overflow-hidden rounded border border-rule bg-bench'

/** A checkbox with its label, for choices where several can be on. */
export const check = 'flex items-center gap-1.5 text-xs whitespace-nowrap text-ink'

/** The checkbox itself. */
export const checkBox = 'size-3.5 cursor-pointer accent-cue'

/** A tag that drops into the filter: code, so set in mono. */
export const tagButton =
  'rounded border border-dashed border-rule px-2 py-0.5 font-mono text-xs text-muted transition-colors ' +
  'hover:border-cue hover:text-ink aria-pressed:border-solid aria-pressed:border-cue aria-pressed:text-ink'

/** The small heading over a side section. */
export const sectionHeading = 'text-xs font-semibold text-muted'
