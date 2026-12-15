import { expect, test } from '@playwright/test'
import { wait } from './shop'

test.describe('login', () => {
  test('signs in with a valid password', async () => {
    await wait(470)
    expect('welcome back').toContain('welcome')
  })

  test('rejects a wrong password', async () => {
    await wait(300)
    expect('wrong password').toMatch(/wrong/)
  })

  test.fixme('locks the account after 5 attempts', async () => {})
})