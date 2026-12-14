import { useSyncExternalStore } from 'react'
import { themeStore, useTheme } from '../../stores'

const query = '(prefers-color-scheme: dark)'
const watchWindows = (onChange: () => void) => {
  const media = window.matchMedia(query)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}
const windowsIsDark = () => window.matchMedia(query).matches

function Sun() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
  )
}

function Moon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 fill-none stroke-current" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  )
}

const button =
  'grid size-7 place-items-center rounded text-muted transition-colors hover:text-ink ' +
  'aria-pressed:bg-cue aria-pressed:text-on-cue'

/** Light or dark in one click. "Same as Windows" stays in Settings; the switch shows what it resolves to. */
export function ThemeSwitch() {
  const theme = useTheme((s) => s.theme)
  const systemDark = useSyncExternalStore(watchWindows, windowsIsDark)
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  const { setTheme } = themeStore.getState()

  return (
    <div className="flex items-center gap-0.5 rounded border border-rule p-0.5" role="group" aria-label="Theme">
      <button
        type="button"
        className={button}
        aria-label="Light theme"
        title="Light theme"
        aria-pressed={!dark}
        onClick={() => setTheme('light')}
      >
        <Sun />
      </button>
      <button
        type="button"
        className={button}
        aria-label="Dark theme"
        title="Dark theme"
        aria-pressed={dark}
        onClick={() => setTheme('dark')}
      >
        <Moon />
      </button>
    </div>
  )
}
