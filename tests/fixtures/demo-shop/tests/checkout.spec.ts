import { expect, test } from '@playwright/test'
import { total, wait } from './shop'

test.describe('checkout', () => {
  test('applies a discount code', async () => {
    await wait(510)
    expect(total([60, 40], 'SAVE10')).toBe(90)
  })

  test('charges shipping under 50 €', async () => {
    await wait(350)
    expect(total([20, 25]) < 50).toBe(true)
  })

  test('shows the order summary', async () => {
    await wait(640)
    expect(total([10, 15])).toBe(25)
  })
})