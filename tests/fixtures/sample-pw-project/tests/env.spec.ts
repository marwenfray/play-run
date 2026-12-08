import { test } from '@playwright/test'

test('reads the environment', ({ baseURL }) => {
  console.log(`target=${process.env.TARGET} url=${baseURL}`)
})
