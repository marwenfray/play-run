import { describe, expect, it } from 'vitest'
import { baseUrlStatus } from '../../src/core/workspace/base-url-status'

const listing = (...urls: (string | undefined)[]) => ({
  config: { filteredProjects: urls.map((baseURL) => ({ use: baseURL ? { baseURL } : {} })) }
})
const url = 'http://app.test'

describe('baseUrlStatus', () => {
  it('is applied when every project uses the value', () => {
    expect(baseUrlStatus(listing(url, `${url}/admin`), url)).toBe('applied')
  })
  it('is partial when only some do', () => {
    expect(baseUrlStatus(listing(url, 'http://fixed'), url)).toBe('partial')
  })
  it('is ignored when none do, including look-alike hosts', () => {
    expect(baseUrlStatus(listing(undefined, `${url}.evil`), url)).toBe('ignored')
  })
  it('is unknown when Playwright does not report it', () => {
    expect(baseUrlStatus({ config: {} }, url)).toBe('unknown')
  })
})
