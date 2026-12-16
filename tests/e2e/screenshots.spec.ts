// README screenshots, with a real model. Skipped unless PLAYRUN_SCREENSHOTS names a folder.
// It runs on the app's real data folder, so close Play Run first, and start it from a normal
// terminal: an app that gives its processes a private %APPDATA% cannot read the saved key. The model and key are never typed here. One failure is explained, which is
// one paid request to the provider. The demo project is added to the recent folders.
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { _electron, expect, test } from '@playwright/test'

const out = process.env.PLAYRUN_SCREENSHOTS
const appData = join(process.env.APPDATA ?? '', 'Play Run')

test.skip(!out, 'Set PLAYRUN_SCREENSHOTS to a folder to take the README screenshots.')
test.setTimeout(240_000)

test('README screenshots', async () => {
  await mkdir(out!, { recursive: true })
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${appData}`] })
  try {
    await app.evaluate(({ dialog, BrowserWindow }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
      BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800)
    }, resolve('tests/fixtures/demo-shop'))
    const page = await app.firstWindow()
    // Playwright fakes a light colour scheme unless told not to.
    await page.emulateMedia({ colorScheme: null })
    const shot = async (name: string) => {
      // Let colour transitions finish, so buttons are caught in their final state.
      await page.waitForTimeout(400)
      await page.screenshot({ path: join(out!, name) })
    }
    const light = () => page.getByRole('button', { name: 'Light theme' }).click()
    const dark = () => page.getByRole('button', { name: 'Dark theme' }).click()

    await page.getByRole('button', { name: 'Open folder' }).click()
    await page.getByRole('button', { name: 'Trust folder' }).click()
    await expect(page.getByText('checkout.spec.ts')).toBeVisible()
    await page.getByRole('button', { name: 'Run tests' }).click()
    await expect(page.getByTestId('run-status')).toHaveText('failed', { timeout: 60_000 })
    // Fold the options away: the results are the point of these pictures.
    await page.locator('[aria-controls="run-options"]').click()

    const timeline = page.getByRole('region', { name: 'Timeline' })
    await timeline.getByRole('button', { name: /applies a discount code, failed/ }).first().click()
    await light()
    await shot('run-light.png')
    await dark()
    await shot('run-dark.png')

    await light()
    await page.getByRole('tab', { name: 'Summary' }).click()
    await expect(page.getByTestId('results-summary')).toBeVisible()
    await shot('summary-light.png')

    // Explain the discount failure with the saved model.
    await page.getByRole('tab', { name: 'Report' }).click()
    const picker = page.getByRole('combobox', { name: 'Model', exact: true })
    if ((await picker.inputValue()) === '') {
      await picker.selectOption({ index: 1 })
    }
    const failures = page.getByRole('navigation', { name: 'Failures' })
    await failures.getByRole('button', { name: /^Explain this: .*applies a discount code/ }).click()
    const preview = page.getByRole('dialog')
    await expect(preview).toContainText('Send 1 failure')
    await shot('preview-light.png')
    await preview.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(failures).toContainText('Explained by', { timeout: 180_000 })
    await failures.getByRole('button', { name: /applies a discount code/ }).first().click()
    const report = page.frameLocator('iframe[title="Test report"]')
    await expect(report.locator('.explain').first()).toBeVisible()
    await report.locator('.explain').first().scrollIntoViewIfNeeded()
    await shot('report-light.png')
    await dark()
    await shot('report-dark.png')
  } finally {
    await app.close()
  }
})
