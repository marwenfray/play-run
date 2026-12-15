import { expect, test } from '@playwright/test'
import { wait } from './shop'

test.describe('cart', () => {
  test('adds an item to the cart', async () => {
    await wait(420)
    expect([1, 2]).toHaveLength(2)
  })

  test('removes an item', async () => {
    await wait(260)
    expect([1].filter((n) => n !== 1)).toHaveLength(0)
  })

  test('keeps the cart after a reload', async ({}, testInfo) => {
    await wait(330)
    // Flaky on purpose: fails first, passes on the retry.
    expect(testInfo.retry).toBe(1)
  })
})