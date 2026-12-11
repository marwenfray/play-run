import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron, expect, test, type Page } from '@playwright/test'

const fixture = resolve('tests/fixtures/sample-pw-project')

async function launch(userData: string) {
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`] })
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  }, fixture)
  const page = await app.firstWindow()
  return { app, page }
}

const pressed = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).getAttribute('aria-pressed')

test('shows the run options bar, keeps the choices, and has no environment fields', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'playrun-e2e-options-'))
  try {
    const first = await launch(userData)
    try {
      const page = first.page
      await page.getByRole('button', { name: 'Open folder' }).click()
      await page.getByRole('button', { name: 'Trust folder' }).click()
      await expect(page.getByRole('button', { name: 'Headless', exact: true })).toBeVisible()

      // Headless is the default, and the three modes are one choice.
      expect(await pressed(page, 'Headless')).toBe('true')
      expect(await pressed(page, 'Headed')).toBe('false')
      await expect(page.getByRole('button', { name: 'UI Mode', exact: true })).toBeVisible()

      // The sample project defines projects, so they take the place of the browser choice.
      await expect(page.getByLabel('alpha')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Chromium', exact: true })).toHaveCount(0)

      // The base URL and env file belong to the project's own config now.
      await expect(page.getByLabel('Env file')).toHaveCount(0)
      await expect(page.getByText('Base URL')).toHaveCount(0)

      await page.getByRole('button', { name: 'Headed', exact: true }).click()
      await page.getByLabel('Workers').selectOption('2')
      expect(await pressed(page, 'Headed')).toBe('true')
      expect(await pressed(page, 'Headless')).toBe('false')
    } finally {
      await first.app.close()
    }

    const second = await launch(userData)
    try {
      const page = second.page
      await page.getByRole('button', { name: 'Open folder' }).click()
      await expect(page.getByRole('button', { name: 'Headed', exact: true })).toBeVisible()
      expect(await pressed(page, 'Headed')).toBe('true')
      await expect(page.getByLabel('Workers')).toHaveValue('2')
    } finally {
      await second.app.close()
    }
  } finally {
    await rm(userData, { recursive: true, force: true })
  }
})
