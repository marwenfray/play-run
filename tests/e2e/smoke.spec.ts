import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron, expect, test } from '@playwright/test'

const fixture = resolve('tests/fixtures/sample-pw-project')

test('opens a project, trusts it and runs its tests', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'playrun-e2e-'))
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`] })
  try {
    // The native folder dialog cannot be driven, so it is replaced.
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, fixture)
    const page = await app.firstWindow()
    const problems: string[] = []
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
    page.on('pageerror', (error) => problems.push(error.message))

    expect(await page.evaluate(() => typeof (globalThis as { require?: unknown }).require)).toBe(
      'undefined'
    )

    await page.getByRole('button', { name: 'Open folder' }).click()
    await expect(page.getByRole('button', { name: 'Run tests' })).toBeDisabled()
    await page.getByRole('button', { name: 'Trust folder' }).click()
    await expect(page.getByLabel('alpha')).toBeVisible()
    await expect(page.getByText('pass.spec.ts')).toBeVisible()

    const status = page.getByTestId('run-status')
    const terminal = page.locator('.xterm-rows')
    const filter = page.getByLabel('Only tests matching (grep or @tag)')

    await filter.fill('passes')
    await page.getByRole('button', { name: 'Run tests' }).click()
    await expect(status).toHaveText('passed', { timeout: 60_000 })
    await expect(terminal).toContainText('2 passed')
    if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, 'passed.png') })

    await filter.fill('slow')
    await page.getByRole('button', { name: 'Run tests' }).click()
    await expect(status).toHaveText('running')
    await expect(terminal).toContainText('Running 2 tests')
    // A reload must not lose control of the run.
    await page.reload()
    await expect(status).toHaveText('running')
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(status).toHaveText('cancelled', { timeout: 20_000 })

    // The reload cleared the open folder, so open it again.
    await page.getByRole('button', { name: 'sample-pw-project' }).click()
    await filter.fill('fails')
    await page.getByRole('button', { name: 'Run tests' }).click()
    await expect(status).toHaveText('failed', { timeout: 60_000 })
    if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, 'failed.png') })

    expect(problems).toEqual([])
  } finally {
    await app.close()
    await rm(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})
