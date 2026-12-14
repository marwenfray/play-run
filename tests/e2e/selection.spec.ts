import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

const fixture = resolve('tests/fixtures/sample-pw-project')

async function open(): Promise<{ app: ElectronApplication; page: Page; userData: string }> {
  const userData = await mkdtemp(join(tmpdir(), 'playrun-e2e-select-'))
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`] })
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  }, fixture)
  const page = await app.firstWindow()
  await page.getByRole('button', { name: 'Open folder' }).click()
  await page.getByRole('button', { name: 'Trust folder' }).click()
  await expect(page.getByRole('button', { name: 'pass.spec.ts', exact: true })).toBeVisible()
  return { app, page, userData }
}

/** Runs, then returns the timeline's blocks: one per attempt of each test. */
async function runAndListBlocks(page: Page) {
  await page.getByRole('button', { name: 'Run tests' }).click()
  await expect(page.getByTestId('run-status')).toHaveText(/passed|failed/, { timeout: 60_000 })
  return page.getByRole('region', { name: 'Timeline' }).getByRole('button')
}

test('runs only the files that were picked', async () => {
  const { app, page, userData } = await open()
  try {
    await page.getByRole('button', { name: 'pass.spec.ts', exact: true }).click()
    await page.getByRole('button', { name: 'env.spec.ts', exact: true }).click({ modifiers: ['Control'] })
    await expect(page.getByText('Selected 2 items')).toBeVisible()

    const blocks = await runAndListBlocks(page)
    // Two files, in both projects. The failing and the 60-second file were left out.
    await expect(blocks).toHaveCount(4)
    await expect(blocks.filter({ hasText: 'passes' })).toHaveCount(2)
    await expect(blocks.filter({ hasText: 'reads the environment' })).toHaveCount(2)
    await expect(blocks.filter({ hasText: /fails|slow/ })).toHaveCount(0)
    // The test list marks what ran.
    await expect(page.getByRole('img', { name: 'passed' }).first()).toBeVisible()
  } finally {
    await app.close()
    await rm(userData, { recursive: true, force: true })
  }
})

test('runs a single test, and the selection can be cleared', async () => {
  const { app, page, userData } = await open()
  try {
    const file = page.getByRole('listitem').filter({
      has: page.getByRole('button', { name: 'pass.spec.ts', exact: true })
    })
    await file.getByRole('button', { name: 'Expand' }).first().click()
    await page.getByRole('button', { name: /^passes/ }).click()
    await page.getByLabel('alpha').check()
    await expect(page.getByText(/Selected: .*pass\.spec\.ts:\d+/)).toBeVisible()

    const blocks = await runAndListBlocks(page)
    await expect(blocks).toHaveCount(1)

    await page.getByRole('button', { name: /^Clear \(1\)/ }).click()
    await expect(page.getByText('No selection: will run all tests')).toBeVisible()
  } finally {
    await app.close()
    await rm(userData, { recursive: true, force: true })
  }
})
