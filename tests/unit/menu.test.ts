import { describe, expect, it } from 'vitest'
import { buildMenuTemplate } from '../../src/main/menu'

describe('application menu', () => {
  it('has no reload or developer tools in packaged builds', () => {
    expect(buildMenuTemplate(true, 'win32')).toEqual([{ role: 'editMenu' }, { role: 'windowMenu' }])
    expect(buildMenuTemplate(true, 'darwin')?.[0]).toEqual({ role: 'appMenu' })
  })

  it('keeps the default menu in development', () => {
    expect(buildMenuTemplate(false, 'win32')).toBeNull()
  })
})
