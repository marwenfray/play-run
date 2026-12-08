import type { MenuItemConstructorOptions } from 'electron'

/** Packaged builds drop reload and developer tools; null keeps Electron's default. */
export function buildMenuTemplate(
  isPackaged: boolean,
  platform: NodeJS.Platform
): MenuItemConstructorOptions[] | null {
  if (!isPackaged) return null
  const menus: MenuItemConstructorOptions[] = [{ role: 'editMenu' }, { role: 'windowMenu' }]
  return platform === 'darwin' ? [{ role: 'appMenu' }, ...menus] : menus
}
