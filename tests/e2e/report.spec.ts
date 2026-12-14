import { cp, mkdtemp, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron, expect, test } from '@playwright/test'

const fixture = resolve('tests/fixtures/sample-pw-project')
const SECRET = 'hunter2secret'
// A made-up key for the fake server on this machine.
const TEST_KEY = 'e2e-test-key-not-real'

const LEAKING_TEST = `import { expect, test } from '@playwright/test'

test('leaks', async () => {
  for (let i = 0; i < 60; i++) await test.step('step ' + i, async () => {})
  console.log(process.env.SECRET_VALUE)
  expect('got ' + process.env.SECRET_VALUE).toBe('nothing')
})
`

test('explains failures only after a preview, and survives the model failing', async () => {
  const base = await mkdtemp(join(tmpdir(), 'playrun-e2e-report-'))
  const project = join(base, 'shop')
  const userData = join(base, 'user-data')
  await cp(fixture, project, { recursive: true })
  await writeFile(join(project, '.env'), `SECRET_VALUE=${SECRET}\n`)
  await writeFile(join(project, 'tests', 'leak.spec.ts'), LEAKING_TEST)
  const link = join(project, 'node_modules')
  await symlink(resolve('node_modules'), link, 'junction')

  const received: { authorization: string | undefined; body: string }[] = []
  let status = 200
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      received.push({ authorization: request.headers.authorization, body })
      response.writeHead(status, { 'content-type': 'application/json' })
      const content = JSON.stringify({
        summary: 'FAKE-SUMMARY the strings differ. <script>alert(1)</script>',
        likelyCause: 'The expected text is wrong.',
        suggestedFix: 'FAKE-FIX expect the real text.',
        confidence: 'high'
      })
      response.end(
        JSON.stringify(
          status === 200
            ? { model: 'fake-model', choices: [{ message: { content }, finish_reason: 'stop' }] }
            : { error: { message: 'the fake server broke' } }
        )
      )
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const serverUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`

  // The run inherits the app's environment, which is how the test gets the secret.
  const app = await _electron.launch({
    args: ['.', `--user-data-dir=${userData}`],
    env: { ...process.env, SECRET_VALUE: SECRET }
  })
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, project)
    const page = await app.firstWindow()
    const problems: string[] = []
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
    page.on('pageerror', (error) => problems.push(error.message))
    const shot = async (name: string) => {
      if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, name) })
    }

    await page.getByRole('button', { name: 'Open folder' }).click()
    await page.getByRole('button', { name: 'Trust folder' }).click()
    await expect(page.getByText('leak.spec.ts')).toBeVisible()
    await page.getByLabel('alpha').check()
    await page.getByLabel('Only tests matching (grep or @tag)').fill('leaks')

    const status_ = page.getByTestId('run-status')
    const report = page.frameLocator('iframe[title="Test report"]')
    const runAndOpenReport = async () => {
      await page.getByRole('button', { name: 'Run tests' }).click()
      await expect(status_).toHaveText('failed', { timeout: 60_000 })
      await page.getByRole('tab', { name: 'Report' }).click()
      await expect(report.getByText('1 failed')).toBeVisible()
    }

    // The Run tab shows the run as a timeline, with the failure picked out.
    await page.getByRole('button', { name: 'Run tests' }).click()
    await expect(status_).toHaveText('failed', { timeout: 60_000 })
    const timeline = page.getByRole('region', { name: 'Timeline' })
    await expect(timeline.getByText('on the clock')).toBeVisible()
    await expect(timeline.getByRole('button', { name: /leaks.*, failed/ })).toHaveAttribute('aria-pressed', 'true')
    const detail = page.getByRole('region', { name: 'Test details' })
    await expect(detail).toContainText('leaks')
    await expect(page.getByRole('button', { name: 'Terminal' })).toHaveAttribute('aria-expanded', 'false')
    await shot('summary.png')
    await detail.getByRole('button', { name: 'Show in report' }).click()
    await expect(page.getByRole('tab', { name: 'Report' })).toHaveAttribute('aria-selected', 'true')
    await expect(report.getByText('1 failed')).toBeVisible()

    // The local report is complete: nothing is hidden from the user on their own screen.
    await expect(report.locator('body')).toContainText(SECRET)

    // No model yet: the report offers to add one, and nothing is sent.
    await expect(page.getByRole('button', { name: /^Explain this/ })).toBeDisabled()
    await page.getByRole('button', { name: 'Add a model in Settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await expect(settings).toBeVisible()
    await settings.getByRole('button', { name: 'Add model' }).click()
    const form = settings.getByRole('form', { name: 'Model' })
    await form.getByLabel('Provider').selectOption({ label: 'Custom (OpenAI-compatible)' })
    await form.getByLabel('Model', { exact: true }).fill('fake-model')
    await form.getByLabel('Server URL').fill(serverUrl)
    await form.getByLabel(/^API key/).fill(TEST_KEY)
    await form.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(form.getByText('Saved.')).toBeVisible()
    await expect(form.getByLabel(/^API key/)).toHaveValue('')
    await expect(settings.getByRole('list', { name: 'Saved models' })).toContainText('key saved')
    await shot('settings.png')
    expect(await readFile(join(userData, 'models.json'), 'utf8')).not.toContain(TEST_KEY)
    await settings.getByRole('button', { name: 'Close' }).click()
    await expect(settings).toBeHidden()
    expect(received).toHaveLength(0)

    const failures = page.getByRole('navigation', { name: 'Failures' })
    await failures.getByRole('button', { name: /^Explain this: .*leaks/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Send 1 failure')
    await expect(dialog).toContainText('fake-model')
    await expect(dialog).toContainText('leaks')
    await expect(dialog).toContainText(serverUrl.replace('/v1', ''))
    await expect(dialog).toContainText('[redacted]')
    await expect(dialog).not.toContainText(SECRET)
    await shot('preview.png')
    expect(received).toHaveLength(0)

    // The frame may read its own position, but nothing in it can run.
    await expect(page.locator('iframe[title="Test report"]')).toHaveAttribute(
      'sandbox',
      'allow-same-origin'
    )
    const steps = report.locator('ol')
    const topOfSteps = () => steps.evaluate((el) => el.getBoundingClientRect().top)
    await steps.evaluate((el) => {
      el.ownerDocument.defaultView!.scrollBy(0, el.getBoundingClientRect().top + 200)
    })
    const before = await topOfSteps()
    expect(before).toBeLessThan(0)

    await dialog.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(report.getByText('FAKE-FIX', { exact: false })).toBeAttached()
    // The explanation appeared above, and the reader stayed where they were.
    await expect.poll(async () => Math.abs((await topOfSteps()) - before)).toBeLessThan(2)
    await expect(page.getByText('1 of 1 failures explained')).toBeVisible()
    await expect(failures).toContainText('Explained by fake-model')
    // Model text is shown as text, never run.
    await expect(report.locator('body')).toContainText('<script>alert(1)</script>')
    await shot('explained.png')

    expect(received).toHaveLength(1)
    expect(received[0].authorization).toBe(`Bearer ${TEST_KEY}`)
    expect(received[0].body).not.toContain(SECRET)
    expect(received[0].body).not.toContain('shop\\\\')
    expect(received[0].body).not.toContain('playrun-e2e-report-')

    // A failed second attempt keeps the first answer, with the error under it.
    status = 500
    await failures.getByRole('button', { name: /^Explain again: .*leaks/ }).click()
    await dialog.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'answered 500' })).toBeVisible()
    await expect(report.getByText('Last attempt failed', { exact: false })).toBeAttached()
    await expect(report.getByText('FAKE-FIX', { exact: false })).toBeAttached()
    await expect(failures).toContainText('Last attempt failed')
    expect(received).toHaveLength(2)

    // A failing model leaves a new run's report usable.
    await page.getByRole('tab', { name: 'Run' }).click()
    await runAndOpenReport()
    // A test the reader closed stays closed when the report updates.
    await report.locator('summary').click()
    await page.getByRole('button', { name: 'Explain all failures' }).click()
    await dialog.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'answered 500' })).toBeVisible()
    await expect(report.getByText('No explanation:', { exact: false })).toBeAttached()
    await expect(report.locator('details')).not.toHaveAttribute('open')
    await expect(report.getByText('1 failed')).toBeVisible()
    await shot('model-failed.png')

    expect(problems).toEqual([])
  } finally {
    await app.close()
    server.closeAllConnections()
    server.close()
    // Remove the link itself so cleanup can never reach the real node_modules.
    await unlink(link)
    await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})
