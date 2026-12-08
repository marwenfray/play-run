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

async function setBaseUrl(page: Page, url: string) {
  const field = page.getByLabel('Base URL', { exact: true })
  await field.fill(url)
  await field.press('Enter')
}

async function savePreset(page: Page, name: string) {
  await page.getByLabel('Preset name').fill(name)
  await page.getByRole('button', { name: 'Save preset' }).click()
  await expect(page.getByLabel('Preset', { exact: true }).locator('option:checked')).toHaveText(name)
}

async function runAndExpect(page: Page, line: string) {
  await page.getByLabel('Only tests matching (grep or @tag)').fill('environment')
  await page.getByRole('button', { name: 'Run tests' }).click()
  await expect(page.getByTestId('run-status')).toHaveText('passed', { timeout: 60_000 })
  await expect(page.locator('.xterm-rows')).toContainText(line)
}

test('presets switch the target environment and survive a restart', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'playrun-e2e-env-'))
  let { app, page } = await launch(userData)
  try {
    await page.getByRole('button', { name: 'Open folder' }).click()
    await page.getByRole('button', { name: 'Trust folder' }).click()
    await expect(page.getByLabel('alpha')).toBeVisible()

    await page.getByRole('button', { name: '@smoke' }).click()
    await expect(page.getByLabel('Only tests matching (grep or @tag)')).toHaveValue('@smoke')

    await page.getByLabel('Env file').selectOption('.env.staging')
    await setBaseUrl(page, 'http://staging.test')
    await expect(page.getByText('does not use')).toBeHidden()
    await page.getByLabel('Only tests matching (grep or @tag)').fill('environment')
    await savePreset(page, 'staging')

    await page.getByLabel('Env file').selectOption({ label: 'None' })
    await setBaseUrl(page, 'http://localhost:3000')
    await savePreset(page, 'local')
    await runAndExpect(page, 'target=undefined url=http://localhost:3000')
    if (process.env.SHOT_DIR) {
      await page.screenshot({ path: join(process.env.SHOT_DIR, 'environments.png') })
    }

    // A variable the config ignores is called out.
    const variable = page.getByLabel('Base URL variable')
    await variable.fill('NOT_USED_URL')
    await variable.press('Enter')
    await expect(page.getByText('does not use NOT_USED_URL')).toBeVisible()
    await variable.fill('BASE_URL')
    await variable.press('Enter')
    await expect(page.getByText('does not use')).toBeHidden()

    // A rejected address leaves the field showing what will really be used.
    await setBaseUrl(page, 'localhost:9999')
    await expect(page.getByLabel('Base URL', { exact: true })).toHaveValue('http://localhost:3000')

    await app.close()
    ;({ app, page } = await launch(userData))
    await page.getByRole('button', { name: 'sample-pw-project' }).click()
    await page.getByLabel('Preset', { exact: true }).selectOption({ label: 'staging' })
    await expect(page.getByLabel('Env file')).toHaveValue('.env.staging')
    await expect(page.getByLabel('Base URL', { exact: true })).toHaveValue('http://staging.test')
    await runAndExpect(page, 'target=staging url=http://staging.test')
  } finally {
    await app.close()
    await rm(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})
