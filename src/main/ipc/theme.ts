import { CHANNELS } from '../../shared/ipc'
import { themeSetSchema } from '../../shared/schemas'
import type { Theme } from '../../shared/types'
import type { Register } from './handle'

/**
 * The renderer remembers the choice; main applies it to the window, so the report
 * frame and the native controls follow it too.
 */
export function registerThemeHandlers(register: Register, apply: (theme: Theme) => void): void {
  register(CHANNELS.themeSet, themeSetSchema, async ({ theme }) => {
    apply(theme)
    return null
  })
}
