import { expect, test } from '@playwright/test'
import { destinationBox, visit } from './support/booking'

test.describe('home page', () => {
  test.beforeEach(async ({ page }) => {
    await visit(page, '/?lang=en-gb')
  })

  test('has the Booking.com title @smoke', async ({ page }) => {
    await expect(page).toHaveTitle(/Booking\.com/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('shows the search form @smoke', async ({ page }) => {
    await expect(destinationBox(page)).toBeVisible()
    await expect(page.getByTestId('searchbox-dates-container')).toBeVisible()
    await expect(page.getByTestId('occupancy-config')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible()
  })

  test('starts with two adults in one room', async ({ page }) => {
    await expect(page.getByTestId('occupancy-config')).toContainText('2 adults')
    await expect(page.getByTestId('occupancy-config')).toContainText('1 room')
  })

  test('shows the travel categories', async ({ page }) => {
    for (const name of ['Stays', 'Flights', 'Car rental']) {
      await expect(page.getByRole('menuitem', { name })).toBeVisible()
    }
  })

  test('has the currency and language pickers in the header', async ({ page }) => {
    await expect(page.getByTestId('header-currency-picker-trigger')).toBeVisible()
    await expect(page.getByTestId('header-language-picker-trigger')).toBeVisible()
  })

  test('offers sign in and register in the header', async ({ page }) => {
    await expect(page.getByTestId('header-sign-in-button')).toBeVisible()
    await expect(page.getByTestId('header-sign-up-button')).toBeVisible()
  })
})
