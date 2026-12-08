import { writeFileSync } from 'node:fs'
import { test } from '@playwright/test'

test('slow', async () => {
  if (process.env.PID_FILE) writeFileSync(process.env.PID_FILE, String(process.pid))
  await new Promise((done) => setTimeout(done, 60_000))
})
