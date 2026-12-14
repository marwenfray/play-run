import { describe, expect, it, vi } from 'vitest'
import { createThemeStore } from '../../src/renderer/src/stores/theme-store'

function setup(saved: string | null) {
  const data = new Map<string, string>(saved === null ? [] : [['playRun.theme', saved]])
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value)
  }
  const root = { dataset: {} as Record<string, string | undefined> }
  const api = { theme: { set: vi.fn().mockResolvedValue({ ok: true, data: null }) } }
  const store = createThemeStore(api, storage, root)
  return { store, data, root, api }
}

describe('theme store', () => {
  it('starts on the saved choice and applies it at once', () => {
    const { store, root, api } = setup('dark')
    expect(store.getState().theme).toBe('dark')
    expect(root.dataset.theme).toBe('dark')
    expect(api.theme.set).toHaveBeenCalledWith('dark')
  })

  it('follows the system when nothing, or nonsense, was saved', () => {
    expect(setup(null).store.getState().theme).toBe('system')
    const { store, root } = setup('purple')
    expect(store.getState().theme).toBe('system')
    expect(root.dataset.theme).toBeUndefined()
  })

  it('remembers a new choice and applies it to the page and the window', () => {
    const { store, data, root, api } = setup(null)
    store.getState().setTheme('light')
    expect(data.get('playRun.theme')).toBe('light')
    expect(root.dataset.theme).toBe('light')
    expect(api.theme.set).toHaveBeenLastCalledWith('light')
    store.getState().setTheme('system')
    expect(root.dataset.theme).toBeUndefined()
  })
})
