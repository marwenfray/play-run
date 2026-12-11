import { expect, test } from '@playwright/test'
import { visit } from './support/booking'

// From a plain browser, Booking.com answers a city search with the city's own page:
// a list of ten properties with a link to each. These tests use that page.
test.describe('city page @destination', () => {
  test.describe('Paris', () => {
    test.beforeEach(async ({ page }) => {
      await visit(page, '/city/fr/paris.en-gb.html')
    })

    test('has Paris in the title and heading @smoke', async ({ page }) => {
      await expect(page).toHaveTitle(/Paris/)
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Paris')
    })

    test('lists ten properties', async ({ page }) => {
      await expect(page.getByTestId('card')).toHaveCount(10)
    })

    test('shows a name, an address and a price for each property', async ({ page }) => {
      for (const part of ['title', 'hotelAddress', 'hotelPrice']) {
        const items = page.getByTestId(part)
        await expect(items).toHaveCount(10)
        for (const item of await items.all()) {
          await expect(item).not.toBeEmpty()
        }
      }
    })

    test('links every property to its own page', async ({ page }) => {
      const links = page.getByTestId('card').getByTestId('titleLink')
      await expect(links).toHaveCount(10)
      for (const link of await links.all()) {
        await expect(link).toHaveAttribute('href', /\/hotel\//)
      }
    })

    test('keeps the search form at the top', async ({ page }) => {
      await expect(page.getByTestId('searchbox-dates-container')).toBeVisible()
      await expect(page.getByTestId('occupancy-config')).toBeVisible()
    })

    test('has a breadcrumb back to the country', async ({ page }) => {
      await expect(page.getByTestId('breadcrumb-list')).toContainText('France')
    })
  })

  test('works for several cities', async ({ page }) => {
    const cities = [
      { path: '/city/de/berlin.en-gb.html', name: 'Berlin' },
      { path: '/city/es/madrid.en-gb.html', name: 'Madrid' },
      { path: '/city/at/vienna.en-gb.html', name: 'Vienna' }
    ]
    for (const city of cities) {
      await test.step(`page for ${city.name}`, async () => {
        await visit(page, city.path)
        await expect(page.getByRole('heading', { level: 1 })).toContainText(city.name)
        await expect(page.getByTestId('card').first()).toBeVisible()
      })
    }
  })
})
