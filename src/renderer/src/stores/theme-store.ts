import { createStore } from 'zustand/vanilla'
import type { PlayRunApi } from '../../../shared/ipc'
import { THEMES, type Theme } from '../../../shared/types'

export type ThemeState = { theme: Theme; setTheme(theme: Theme): void }

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void }
type Root = { dataset: Record<string, string | undefined> }

const KEY = 'playRun.theme'

/**
 * Light, dark, or whatever Windows uses. The page switches at once through
 * `data-theme`; main switches the window, so the report frame follows too.
 */
export function createThemeStore(api: Pick<PlayRunApi, 'theme'>, storage: Storage, root: Root) {
  const apply = (theme: Theme) => {
    if (theme === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
    void api.theme.set(theme)
  }

  const saved = storage.getItem(KEY)
  const initial: Theme = (THEMES as readonly string[]).includes(saved ?? '') ? (saved as Theme) : 'system'
  apply(initial)

  return createStore<ThemeState>()((set) => ({
    theme: initial,
    setTheme(theme) {
      storage.setItem(KEY, theme)
      apply(theme)
      set({ theme })
    }
  }))
}
