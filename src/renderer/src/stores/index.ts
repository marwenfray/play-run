import { useStore } from 'zustand'
import { createRunStore, type RunState } from './run-store'
import { createWorkspaceStore, type WorkspaceState } from './workspace-store'

export const workspaceStore = createWorkspaceStore(window.playRun)
export const runStore = createRunStore(window.playRun)

export const useWorkspace = <T,>(select: (state: WorkspaceState) => T) =>
  useStore(workspaceStore, select)
export const useRun = <T,>(select: (state: RunState) => T) => useStore(runStore, select)
