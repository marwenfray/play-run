import { expect, test } from '@playwright/test'
import { chooseDestination, destinationBox, inDays, visit } from './support/booking'

test.describe('search form @search', () => {
  test.beforeEach(async ({ page }) => {
    await visit(page, '/?lang=en-gb')
  })

  test('suggests places while typing @smoke', async ({ page }) => {
    const box = destinationBox(page)
    await box.click()
    await box.pressSequentially('Lisbon', { delay: 60 })
    const options = page.getByTestId('autocomplete-results-options').getByRole('option')
    await expect(options.filter({ hasText: 'Lisbon' }).first()).toBeVisible()
  })

  test('fills the box with the chosen suggestion', async ({ page }) => {
    await chooseDestination(page, 'Amsterdam')
    await expect(destinationBox(page)).toHaveValue(/Amsterdam/)
  })

  test('opens the calendar and shows the chosen dates', async ({ page }) => {
    await page.getByTestId('searchbox-dates-container').click()
    await expect(page.getByTestId('searchbox-datepicker-calendar')).toBeVisible()
    await page.locator(`[data-date="${inDays(30)}"]`).click()
    await page.locator(`[data-date="${inDays(32)}"]`).click()
    await expect(page.getByTestId('date-display-field-start')).not.toContainText('Check-in date')
    await expect(page.getByTestId('date-display-field-end')).not.toContainText('Check-out date')
  })

  test('opens the guest and room picker', async ({ page }) => {
    await page.getByTestId('occupancy-config').click()
    await expect(page.getByTestId('occupancy-config')).toHaveAttribute('aria-expanded', 'true')
  })

  test('searching for a city leaves the home page', async ({ page }) => {
    await chooseDestination(page, 'Rome')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    // Booking.com answers with a page about the place (a city, a district, or a results list).
    await expect(page).toHaveURL(/rome|searchresults/i)
    await expect(page).not.toHaveURL(/index\.en-gb\.html/)
  })
})
