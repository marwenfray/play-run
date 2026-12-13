/** Text and select boxes: recessed into the panel. */
export const field =
  'h-8 rounded-sm border border-rule bg-bench px-2 py-1 text-ink outline-none placeholder:text-muted/70 focus:border-cue'

/** A secondary button: a plain key on the desk. */
export const quietButton =
  'rounded-sm border border-rule bg-panel px-3 py-1 font-medium hover:border-muted hover:bg-hover'

/** The main button. Dark lettering on the cue amber, like Run. */
export const primaryButton =
  'rounded-sm bg-cue px-4 py-1 font-semibold text-on-cue hover:bg-cue-strong'

/** The label beside a group of options, in sentence case. */
export const optionLabel = 'text-xs whitespace-nowrap text-muted'

/** One switch in a row where only one can be on. Wrap the row in `segmented`. */
export const segment =
  'px-3 py-1 text-xs whitespace-nowrap text-muted transition-colors hover:text-ink ' +
  'aria-pressed:bg-cue aria-pressed:font-semibold aria-pressed:text-on-cue'

/** The housing of a segmented switch. */
export const segmented =
  'inline-flex divide-x divide-rule overflow-hidden rounded-sm border border-rule bg-bench'

/** A checkbox with its label, for choices where several can be on. */
export const check = 'flex items-center gap-1.5 text-xs whitespace-nowrap text-ink'

/** The checkbox itself, in the cue colour. */
export const checkBox = 'size-3.5 cursor-pointer accent-cue'

/** A tag that drops into the filter: code, so set in mono. */
export const tagButton =
  'rounded-sm border border-dashed border-rule px-2 py-0.5 font-mono text-xs text-muted transition-colors ' +
  'hover:border-cue hover:text-ink aria-pressed:border-solid aria-pressed:border-cue aria-pressed:text-cue'
