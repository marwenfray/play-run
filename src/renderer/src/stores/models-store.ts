import { createStore } from 'zustand/vanilla'
import type { PlayRunApi } from '../../../shared/ipc'
import { modelInputSchema } from '../../../shared/schemas'
import type { ModelInput, ModelsView } from '../../../shared/types'

export type ModelsState = {
  view: ModelsView | null
  /** Whether the Settings dialog is open. */
  open: boolean
  /** The model in the form: a saved id, 'new', or none. */
  editingId: string | null
  error: string | null
  notice: string | null
  load(): Promise<void>
  openSettings(): Promise<void>
  closeSettings(): void
  edit(id: string | null): void
  /** Returns the saved model's id, or null if it was not saved. */
  save(input: ModelInput, apiKey?: string | null): Promise<string | null>
  saveAndTest(input: ModelInput, apiKey?: string | null): Promise<void>
  remove(id: string): Promise<void>
  setActive(id: string | null): Promise<void>
}

function problemWith(input: ModelInput): string | null {
  if (modelInputSchema.safeParse(input).success) return null
  if (!input.model.trim()) return 'Enter a model name.'
  if (input.provider === 'openai') return 'Enter a server URL: https, or http for this computer only.'
  return 'Check the model settings.'
}

export function createModelsUiStore(api: PlayRunApi) {
  return createStore<ModelsState>()((set, get) => ({
    view: null,
    open: false,
    editingId: null,
    error: null,
    notice: null,

    async load() {
      const result = await api.models.list()
      if (result.ok) set({ view: result.data })
      else set({ error: result.error.message })
    },

    async openSettings() {
      set({ open: true, error: null, notice: null })
      await get().load()
    },

    closeSettings: () => set({ open: false, editingId: null, error: null, notice: null }),

    edit: (editingId) => set({ editingId, error: null, notice: null }),

    async save(input, apiKey) {
      // A name left empty takes the model's.
      const named = { ...input, name: input.name.trim() || input.model.trim() }
      const problem = problemWith(named)
      if (problem) {
        set({ error: problem, notice: null })
        return null
      }
      const result = await api.models.save(named, apiKey)
      if (!result.ok) {
        set({ error: result.error.message, notice: null })
        return null
      }
      const saved = named.id
        ? result.data.models.find((m) => m.id === named.id)
        : result.data.models.find((m) => m.name.toLowerCase() === named.name.toLowerCase())
      const editingId = saved?.id ?? null
      set({ view: result.data, editingId, error: null, notice: 'Saved.' })
      return editingId
    },

    async saveAndTest(input, apiKey) {
      const id = await get().save(input, apiKey)
      if (!id) return
      set({ notice: 'Testing the connection…' })
      const result = await api.llm.test(id)
      if (result.ok) set({ notice: 'The connection works.', error: null })
      else set({ notice: null, error: result.error.message })
    },

    async remove(id) {
      const result = await api.models.delete(id)
      if (!result.ok) {
        set({ error: result.error.message })
        return
      }
      set({
        view: result.data,
        editingId: get().editingId === id ? null : get().editingId,
        error: null,
        notice: null
      })
    },

    async setActive(id) {
      const result = await api.models.setActive(id)
      if (result.ok) set({ view: result.data })
      else set({ error: result.error.message })
    }
  }))
}
