import { expect, test } from '@playwright/test'
import { visit } from './support/booking'

test.describe('navigation', () => {
  test('a missing page answers 404', async ({ page }) => {
    const response = await page.goto('/this-page-does-not-exist-12345.html')
    expect(response?.status()).toBe(404)
  })

  test('the logo leads to the home page @smoke', async ({ page }) => {
    await visit(page, '/city/fr/paris.en-gb.html')
    await page.getByTestId('header-booking-logo').click()
    await expect(page).toHaveURL(/booking\.com\/index\.en-gb\.html/)
  })

  test('the footer links to destination lists', async ({ page }) => {
    await visit(page, '/?lang=en-gb')
    const footer = page.getByTestId('full-footer')
    await expect(footer.getByRole('link', { name: 'Countries' })).toBeVisible()
    await expect(footer.getByRole('link', { name: 'Cities' })).toBeVisible()
  })

  test('the language follows the URL', async ({ page }) => {
    await visit(page, '/?lang=de')
    await expect(page.locator('html')).toHaveAttribute('lang', /^de/)
  })
})
