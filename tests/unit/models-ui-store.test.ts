import { describe, expect, it } from 'vitest'
import { createModelsUiStore } from '../../src/renderer/src/stores/models-store'
import type { ModelInput } from '../../src/shared/types'
import { fail, fakeApi, MODEL_ID, modelsView, modelView, ok, OTHER_MODEL_ID } from './fake-api'

const deepseek: ModelInput = {
  id: null,
  name: 'DeepSeek',
  preset: 'deepseek',
  provider: 'openai',
  model: 'deepseek-flash',
  baseUrl: 'https://api.deepseek.com/v1'
}

function setup() {
  const fake = fakeApi()
  return { ...fake, store: createModelsUiStore(fake.api) }
}

describe('models ui store', () => {
  it('opening Settings loads the models', async () => {
    const { store, api } = setup()
    await store.getState().openSettings()
    expect(api.models.list).toHaveBeenCalled()
    expect(store.getState()).toMatchObject({ open: true, view: { activeId: MODEL_ID } })
  })

  it('save keeps the dialog open and shows "Saved."', async () => {
    const { store, api } = setup()
    const saved = modelView({ id: OTHER_MODEL_ID, name: 'DeepSeek', preset: 'deepseek' })
    api.models.save.mockResolvedValueOnce(ok(modelsView({ models: [modelView(), saved] })))
    await store.getState().openSettings()
    store.getState().edit('new')
    expect(await store.getState().save(deepseek, 'sk-1')).toBe(OTHER_MODEL_ID)
    expect(api.models.save).toHaveBeenCalledWith(deepseek, 'sk-1')
    expect(store.getState()).toMatchObject({
      open: true,
      notice: 'Saved.',
      error: null,
      editingId: OTHER_MODEL_ID
    })
  })

  it('a failed save shows the error and keeps editing', async () => {
    const { store, api } = setup()
    api.models.save.mockResolvedValueOnce(fail('A model named "DeepSeek" already exists.'))
    store.getState().edit('new')
    expect(await store.getState().save(deepseek)).toBeNull()
    expect(store.getState()).toMatchObject({
      error: 'A model named "DeepSeek" already exists.',
      notice: null,
      editingId: 'new'
    })
  })

  it('an empty name falls back to the model id', async () => {
    const { store, api } = setup()
    await store.getState().save({ ...deepseek, name: '  ' })
    expect(api.models.save).toHaveBeenCalledWith({ ...deepseek, name: 'deepseek-flash' }, undefined)
  })

  it('checks the form before sending it', async () => {
    const { store, api } = setup()
    expect(await store.getState().save({ ...deepseek, model: ' ' })).toBeNull()
    expect(store.getState().error).toBe('Enter a model name.')
    expect(await store.getState().save({ ...deepseek, baseUrl: 'http://example.com/v1' })).toBeNull()
    expect(store.getState().error).toBe('Enter a server URL: https, or http for this computer only.')
    expect(api.models.save).not.toHaveBeenCalled()
  })

  it('remove calls models.delete and refreshes the list', async () => {
    const { store, api } = setup()
    await store.getState().openSettings()
    store.getState().edit(MODEL_ID)
    await store.getState().remove(MODEL_ID)
    expect(api.models.delete).toHaveBeenCalledWith(MODEL_ID)
    expect(store.getState()).toMatchObject({ view: { models: [] }, editingId: null })
  })

  it('test saves first, then calls llm.test with the model id', async () => {
    const { store, api } = setup()
    const saved = modelView({ id: OTHER_MODEL_ID, name: 'DeepSeek' })
    api.models.save.mockResolvedValueOnce(ok(modelsView({ models: [saved] })))
    await store.getState().saveAndTest(deepseek, 'sk-1')
    expect(api.models.save.mock.invocationCallOrder[0]).toBeLessThan(
      api.llm.test.mock.invocationCallOrder[0]
    )
    expect(api.llm.test).toHaveBeenCalledWith(OTHER_MODEL_ID)
    expect(store.getState().notice).toBe('The connection works.')
  })

  it('does not test when saving failed', async () => {
    const { store, api } = setup()
    api.models.save.mockResolvedValueOnce(fail('nope'))
    await store.getState().saveAndTest(deepseek)
    expect(api.llm.test).not.toHaveBeenCalled()
  })

  it('shows a failed connection test as an error', async () => {
    const { store, api } = setup()
    api.llm.test.mockResolvedValueOnce(fail('Could not reach localhost.'))
    await store.getState().saveAndTest({ ...deepseek, id: MODEL_ID })
    expect(store.getState()).toMatchObject({ error: 'Could not reach localhost.', notice: null })
  })

  it('sets the active model', async () => {
    const { store, api } = setup()
    await store.getState().setActive(OTHER_MODEL_ID)
    expect(api.models.setActive).toHaveBeenCalledWith(OTHER_MODEL_ID)
    expect(store.getState().view?.activeId).toBe(OTHER_MODEL_ID)
  })

  it('closing clears messages and the form', async () => {
    const { store } = setup()
    await store.getState().openSettings()
    store.getState().edit('new')
    store.getState().closeSettings()
    expect(store.getState()).toMatchObject({ open: false, editingId: null, error: null, notice: null })
  })
})
