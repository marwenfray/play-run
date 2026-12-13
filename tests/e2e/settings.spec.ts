import { access, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron, expect, test } from '@playwright/test'

const fixture = resolve('tests/fixtures/sample-pw-project')

async function launch(userData: string) {
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`] })
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  }, fixture)
  const page = await app.firstWindow()
  return { app, page }
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false
  )

/** Every file name under a folder, skipping node_modules. */
async function filesIn(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true, recursive: true })
  return entries
    .filter((e) => e.isFile() && !e.parentPath.includes('node_modules'))
    .map((e) => e.name)
}

test('saves AI models in the app data folder only, and keeps them across launches', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'playrun-e2e-settings-'))
  try {
    const first = await launch(userData)
    try {
      const page = first.page
      await page.getByRole('button', { name: 'Open folder' }).click()
      await page.getByRole('button', { name: 'Trust folder' }).click()

      await page.getByRole('button', { name: 'Settings', exact: true }).click()
      const settings = page.getByRole('dialog', { name: 'Settings' })
      await expect(settings).toBeVisible()
      await expect(settings.getByText('No models yet')).toBeVisible()

      // A local server fills its address and needs no key.
      await settings.getByRole('button', { name: 'Add model' }).click()
      const form = settings.getByRole('form', { name: 'Model' })
      await form.getByLabel('Provider').selectOption({ label: 'Ollama (this computer)' })
      await expect(form.getByLabel('Server URL')).toHaveValue('http://localhost:11434/v1')
      await expect(form.getByLabel(/^API key/)).toHaveCount(0)
      await form.getByLabel('Name').fill('Local llama')
      await form.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(form.getByText('Saved.')).toBeVisible()

      // An external API asks for a key and offers its models.
      await settings.getByRole('button', { name: 'Add model' }).click()
      await form.getByLabel('Provider').selectOption({ label: 'DeepSeek' })
      await expect(form.getByLabel('Server URL')).toHaveValue('https://api.deepseek.com/v1')
      await expect(form.getByLabel(/^API key/)).toBeVisible()
      await expect(form.getByLabel('Model', { exact: true })).toHaveValue('deepseek-flash')
      await form.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(form.getByText('Saved.')).toBeVisible()

      const list = settings.getByRole('list', { name: 'Saved models' })
      await expect(list.getByRole('listitem')).toHaveCount(2)
      await expect(list).toContainText('this computer')

      // Deleting asks first.
      page.once('dialog', (dialog) => void dialog.dismiss())
      await settings.getByRole('button', { name: 'Delete deepseek-flash' }).click()
      await expect(list.getByRole('listitem')).toHaveCount(2)
      page.once('dialog', (dialog) => void dialog.accept())
      await settings.getByRole('button', { name: 'Delete deepseek-flash' }).click()
      await expect(list.getByRole('listitem')).toHaveCount(1)

      await page.keyboard.press('Escape')
      await expect(settings).toBeHidden()
    } finally {
      await first.app.close()
    }

    // Stored with the app, never in the project.
    expect(await exists(join(userData, 'models.json'))).toBe(true)
    const projectFiles = await filesIn(fixture)
    expect(projectFiles).not.toContain('models.json')
    expect(projectFiles).not.toContain('llm.json')

    const second = await launch(userData)
    try {
      const page = second.page
      await page.getByRole('button', { name: 'Settings', exact: true }).click()
      const list = page.getByRole('list', { name: 'Saved models' })
      await expect(list.getByRole('listitem')).toHaveCount(1)
      await expect(list).toContainText('Local llama')
    } finally {
      await second.app.close()
    }
  } finally {
    await rm(userData, { recursive: true, force: true })
  }
})
