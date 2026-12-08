import { describe, expect, it } from 'vitest'
import { parseListing } from '../../src/core/workspace/parse-listing'
import sample from './listing.sample.json'

describe('parseListing', () => {
  it('reads projects and nested suites, merging a test listed twice', () => {
    expect(parseListing(sample)).toEqual({
      projects: ['alpha', 'beta'],
      errors: [],
      baseUrlStatus: null,
      suites: [
        {
          title: 'pass.spec.ts',
          file: 'pass.spec.ts',
          tests: [],
          suites: [
            {
              title: 'group',
              file: 'pass.spec.ts',
              tests: [{ title: 'passes', line: 3, tags: ['smoke'] }],
              suites: []
            }
          ]
        }
      ]
    })
  })

  it('drops the empty project name Playwright uses when none are configured', () => {
    expect(parseListing({ config: { projects: [{ name: '' }] }, suites: [] }).projects).toEqual([])
  })

  it('throws LIST_FAILED on unrecognised JSON', () => {
    expect(() => parseListing({ nope: true })).toThrow(
      expect.objectContaining({ code: 'LIST_FAILED' })
    )
  })
})
