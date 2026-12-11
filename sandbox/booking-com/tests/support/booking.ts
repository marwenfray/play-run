import { expect, test, type Locator, type Page } from '@playwright/test'

/** `yyyy-mm-dd`, this many days from today. */
export function inDays(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

// Text of the pages a site shows when it thinks it is talking to a robot.
const CHALLENGE = /confirm you are (a )?human|are you a robot|captcha|verify you are human|unusual traffic/i

/**
 * Opens a page and gets the usual pop-ups out of the way.
 *
 * If Booking.com shows a bot check, the test is skipped with a reason. Nothing here tries
 * to get past it.
 */
export async function visit(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('load').catch(() => {})
  await expectNoChallenge(page)
  await dismissOverlays(page)
}

export async function expectNoChallenge(page: Page): Promise<void> {
  const text = await page.locator('body').innerText({ timeout: 15_000 }).catch(() => '')
  const title = await page.title().catch(() => '')
  const blocked = CHALLENGE.test(`${title}\n${text.slice(0, 2000)}`) || /\/captcha/i.test(page.url())
  test.skip(blocked, 'Booking.com showed a bot check, so this test cannot run from here.')
}

/** Declines optional cookies and closes the sign-in offer, if they appear. */
export async function dismissOverlays(page: Page): Promise<void> {
  // Optional cookies are declined, not accepted.
  await closeIfShown(page.locator('#onetrust-reject-all-handler'))
  // The sign-in offer makes the whole page inert until it is closed.
  await closeIfShown(page.getByRole('button', { name: /Dismiss sign.in info/i }))
}

/** Clicks the control if it shows up within a few seconds. Not showing up is fine. */
async function closeIfShown(control: Locator, waitMs = 8_000): Promise<void> {
  const shown = await control
    .waitFor({ state: 'visible', timeout: waitMs })
    .then(() => true)
    .catch(() => false)
  if (!shown) return
  await control.click()
  await expect(control).toBeHidden()
}

/** The destination box of the search form. */
export function destinationBox(page: Page) {
  return page.getByRole('combobox', { name: 'Search in your own words' })
}

/** Types a destination and picks the first suggestion that matches it. */
export async function chooseDestination(page: Page, name: string): Promise<void> {
  const box = destinationBox(page)
  await box.click()
  await box.pressSequentially(name, { delay: 60 })
  // The list updates as you type, so wait for a suggestion that is about this name.
  const suggestion = page
    .getByTestId('autocomplete-results-options')
    .getByRole('option')
    .filter({ hasText: name })
    .first()
  await suggestion.click()
}
