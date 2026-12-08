import { cp, mkdtemp, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { listTests } from '../../src/core/workspace/list-tests'

const fixture = resolve('tests/fixtures/sample-pw-project')

async function withCopy(change: (root: string) => Promise<void>, use: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'playrun-list-'))
  const link = join(root, 'node_modules')
  await cp(fixture, root, { recursive: true })
  await symlink(resolve('node_modules'), link, 'junction')
  try {
    await change(root)
    await use(root)
  } finally {
    await unlink(link)
    await rm(root, { recursive: true, force: true })
  }
}

const list = (root: string, timeoutMs?: number) =>
  listTests({ workspaceRoot: root, configPath: join(root, 'playwright.config.ts'), timeoutMs })

describe('listTests', () => {
  it('lists projects and spec files', async () => {
    const listing = await list(fixture)
    expect(listing.projects).toEqual(['alpha', 'beta'])
    expect(listing.suites.map((s) => s.file).sort()).toEqual([
      'env.spec.ts',
      'fail.spec.ts',
      'pass.spec.ts',
      'slow.spec.ts'
    ])
    expect(listing.errors).toEqual([])
  })

  it('surfaces a syntax error', async () => {
    await withCopy(
      (root) => writeFile(join(root, 'tests', 'broken.spec.ts'), "test('x', () => {\n"),
      async (root) => {
        expect((await list(root)).errors[0]).toContain('broken.spec.ts')
      }
    )
  })

  it('surfaces a broken config', async () => {
    await withCopy(
      (root) => writeFile(join(root, 'playwright.config.ts'), 'export default {\n'),
      async (root) => {
        const outcome = await list(root).then(
          (listing) => listing.errors.join('\n'),
          (error: Error) => error.message
        )
        expect(outcome).toContain('playwright.config.ts')
      }
    )
  })

  it('stops the Playwright process when aborted', async () => {
    let pidFile = ''
    await withCopy(
      async (root) => {
        pidFile = join(root, 'config.pid')
        await writeFile(
          join(root, 'playwright.config.ts'),
          `require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
const end = Date.now() + 60_000
while (Date.now() < end) {}
export default {}
`
        )
      },
      async (root) => {
        const controller = new AbortController()
        const listing = listTests({
          workspaceRoot: root,
          configPath: join(root, 'playwright.config.ts'),
          signal: controller.signal
        })
        const failed = expect(listing).rejects.toMatchObject({ code: 'LIST_FAILED' })
        let pid = 0
        for (let i = 0; i < 100 && !pid; i++) {
          await new Promise((done) => setTimeout(done, 100))
          pid = Number(await readFile(pidFile, 'utf8').catch(() => ''))
        }
        expect(pid).toBeGreaterThan(0)
        controller.abort()
        await failed
        expect(() => process.kill(pid, 0)).toThrow()
      }
    )
  }, 20_000)

  it('gives up on a config that never finishes loading', async () => {
    await withCopy(
      (root) =>
        writeFile(
          join(root, 'playwright.config.ts'),
          'const end = Date.now() + 60_000\nwhile (Date.now() < end) {}\nexport default {}\n'
        ),
      async (root) => {
        await expect(list(root, 3000)).rejects.toMatchObject({
          code: 'LIST_FAILED',
          message: expect.stringContaining('timed out')
        })
      }
    )
  })
})
