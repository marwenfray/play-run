import { useStore } from 'zustand'
import { createLayoutStore, type LayoutState } from './layout-store'
import { createModelsUiStore, type ModelsState } from './models-store'
import { createReportStore, followRuns, type ReportState } from './report-store'
import { createRunStore, type RunState } from './run-store'
import { createThemeStore, type ThemeState } from './theme-store'
import { createWorkspaceStore, type WorkspaceState } from './workspace-store'

export const themeStore = createThemeStore(window.playRun, window.localStorage, document.documentElement)
export const layoutStore = createLayoutStore()
export const workspaceStore = createWorkspaceStore(window.playRun)
export const runStore = createRunStore(window.playRun)
export const modelsStore = createModelsUiStore(window.playRun)
export const reportStore = createReportStore(window.playRun, {
  activeModelId: () => modelsStore.getState().view?.activeId ?? null,
  openSettings: () => void modelsStore.getState().openSettings()
})
followRuns(reportStore, runStore, workspaceStore)

export const useWorkspace = <T,>(select: (state: WorkspaceState) => T) =>
  useStore(workspaceStore, select)
export const useRun = <T,>(select: (state: RunState) => T) => useStore(runStore, select)
export const useReport = <T,>(select: (state: ReportState) => T) =>
  useStore(reportStore, select)
export const useModels = <T,>(select: (state: ModelsState) => T) =>
  useStore(modelsStore, select)
export const useTheme = <T,>(select: (state: ThemeState) => T) => useStore(themeStore, select)
export const useLayout = <T,>(select: (state: LayoutState) => T) => useStore(layoutStore, select)
