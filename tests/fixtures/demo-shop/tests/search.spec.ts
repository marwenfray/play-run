import { expect, test } from '@playwright/test'
import { search, wait } from './shop'

test.describe('search', () => {
  test('finds products by name', async () => {
    await wait(720)
    expect(search('shirt')).toHaveLength(2)
  })

  test('filters by colour', async () => {
    await wait(380)
    expect(search('green')).toEqual(['green hat'])
  })

  test('forgives a typo', async () => {
    await wait(450)
    expect(search('blew shirt')).toEqual(['blue shirt'])
  })
})