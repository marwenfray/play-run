import { describe, expect, it } from 'vitest'
import { canCancel, createRunStore, isActive } from '../../src/renderer/src/stores/run-store'
import { fail, fakeApi, ok } from './fake-api'

const options = { projects: [], workers: null, headed: false, grep: null }

describe('run store', () => {
  it('applies status events that arrive before start resolves', async () => {
    const { api, emit } = fakeApi()
    api.run.start.mockImplementationOnce(async () => {
      emit('r1', 'running')
      emit('r1', 'passed')
      return ok({ runId: 'r1' })
    })
    const store = createRunStore(api)
    await store.getState().start('a', options)
    expect(store.getState()).toMatchObject({ status: 'passed', runId: 'r1' })
  })

  it('ignores events from an older run', async () => {
    const { api, emit } = fakeApi()
    const store = createRunStore(api)
    await store.getState().start('a', options)
    emit('r1', 'passed')
    api.run.start.mockResolvedValueOnce(ok({ runId: 'r2' }))
    await store.getState().start('a', options)
    emit('r1', 'failed')
    expect(store.getState()).toMatchObject({ status: 'queued', runId: 'r2' })
  })

  it('enables cancel only while queued or running', async () => {
    const { api, emit } = fakeApi()
    const store = createRunStore(api)
    expect(canCancel(store.getState())).toBe(false)
    await store.getState().start('a', options)
    expect(canCancel(store.getState())).toBe(true)
    emit('r1', 'running')
    expect(canCancel(store.getState())).toBe(true)
    emit('r1', 'cancelled')
    expect(canCancel(store.getState())).toBe(false)
    expect(isActive(store.getState())).toBe(false)
  })

  it('shows why a run could not start', async () => {
    const { api } = fakeApi()
    api.run.start.mockResolvedValueOnce(fail('Node.js was not found.'))
    const store = createRunStore(api)
    await store.getState().start('a', options)
    expect(store.getState()).toMatchObject({ status: 'error', error: 'Node.js was not found.' })
  })

  it('ignores a second start while one is in progress', async () => {
    const { api } = fakeApi()
    const store = createRunStore(api)
    await Promise.all([store.getState().start('a', options), store.getState().start('a', options)])
    expect(api.run.start).toHaveBeenCalledOnce()
  })
})
