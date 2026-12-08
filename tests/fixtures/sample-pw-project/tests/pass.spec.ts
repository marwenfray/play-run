import { expect, test } from '@playwright/test'

test('passes', { tag: '@smoke' }, () => {
  expect(1 + 1).toBe(2)
})
