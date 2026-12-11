import { expect, test } from '@playwright/test'
import { expectNoChallenge, visit } from './support/booking'

// Looks at the sign-in page only. No account is used and nothing is typed or submitted.
test.describe('sign in page @account', () => {
  test.beforeEach(async ({ page }) => {
    await visit(page, '/?lang=en-gb')
    await page.getByTestId('header-sign-in-button').click()
    await page.waitForURL(/account\.booking\.com\/sign-in/)
    await expectNoChallenge(page)
  })

  test('is titled for signing in or creating an account @smoke', async ({ page }) => {
    await expect(page).toHaveTitle(/Sign in or create an account/)
    await expect(page.getByRole('heading', { name: 'Sign in or create an account' })).toBeVisible()
  })

  test('asks for an email address @smoke', async ({ page }) => {
    await expect(page.getByLabel('Email address')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue with email' })).toBeVisible()
  })

  test('offers other ways to sign in', async ({ page }) => {
    await expect(page.getByText('or use one of these options')).toBeVisible()
  })

  test('links to the terms and the privacy notice', async ({ page }) => {
    await expect(page.getByRole('link', { name: /Terms.*conditions/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Privacy/i }).first()).toBeVisible()
  })
})
