import { describe, expect, it } from 'vitest'
import { buildWindowOptions } from '../../src/main/window'

describe('buildWindowOptions', () => {
  it('locks down the renderer', () => {
    const { webPreferences } = buildWindowOptions('/p/index.cjs')
    expect(webPreferences).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      preload: '/p/index.cjs'
    })
  })
})
