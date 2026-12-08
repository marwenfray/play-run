import { useStore } from 'zustand'
import { createReportStore, followRuns, type ReportState } from './report-store'
import { createRunStore, type RunState } from './run-store'
import { createWorkspaceStore, type WorkspaceState } from './workspace-store'

export const workspaceStore = createWorkspaceStore(window.playRun)
export const runStore = createRunStore(window.playRun)
export const reportStore = createReportStore(window.playRun)
followRuns(reportStore, runStore, workspaceStore)

export const useWorkspace = <T,>(select: (state: WorkspaceState) => T) =>
  useStore(workspaceStore, select)
export const useRun = <T,>(select: (state: RunState) => T) => useStore(runStore, select)
export const useReport = <T,>(select: (state: ReportState) => T) =>
  useStore(reportStore, select)
