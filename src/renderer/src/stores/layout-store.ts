import { createStore } from 'zustand/vanilla'

/** How the window is arranged, nothing more: it is not saved. */
export type LayoutState = { optionsOpen: boolean; toggleOptions(): void }

export const createLayoutStore = () =>
  createStore<LayoutState>()((set, get) => ({
    optionsOpen: true,
    toggleOptions: () => set({ optionsOpen: !get().optionsOpen })
  }))
