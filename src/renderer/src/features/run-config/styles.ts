/** Text and select boxes. */
export const field =
  'rounded-md border border-rule bg-hover px-2 py-1 text-ink outline-none focus:border-cue'

/** A secondary button: outlined, filled on hover. */
export const quietButton =
  'rounded-md border border-rule px-3 py-1 font-semibold hover:bg-hover'

/** The main button. White on the accent, like Run. */
export const primaryButton =
  'rounded-md bg-cue px-4 py-1 font-semibold text-white hover:bg-cue-strong'

/** The small label above or beside a group of options. */
export const optionLabel = 'text-[11px] font-semibold tracking-wide whitespace-nowrap text-muted uppercase'

/** A rounded toggle. Selected ones fill with the accent. */
export const pill =
  'rounded-full border border-rule px-3 py-0.5 text-xs whitespace-nowrap text-muted transition-colors ' +
  'hover:border-cue hover:text-ink aria-pressed:border-cue aria-pressed:bg-cue aria-pressed:font-semibold aria-pressed:text-white'

/** A pill that wraps a checkbox, for choices where several can be on. */
export const checkPill =
  'relative rounded-full border border-rule px-3 py-0.5 text-xs whitespace-nowrap text-muted transition-colors ' +
  'hover:border-cue hover:text-ink has-checked:border-cue has-checked:bg-cue has-checked:font-semibold has-checked:text-white ' +
  'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cue'
