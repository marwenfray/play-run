import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { CHANNELS, type PlayRunApi } from '../shared/ipc'

// Passes only the payload on, never the Electron event object.
function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: PlayRunApi = {
  workspace: {
    pick: () => ipcRenderer.invoke(CHANNELS.workspacePick),
    openRecent: (id) => ipcRenderer.invoke(CHANNELS.workspaceOpenRecent, { id }),
    listRecent: () => ipcRenderer.invoke(CHANNELS.workspaceListRecent),
    trust: (id) => ipcRenderer.invoke(CHANNELS.workspaceTrust, { id }),
    listTests: (id, target) => ipcRenderer.invoke(CHANNELS.workspaceListTests, { id, target })
  },
  preset: {
    list: (workspaceId) => ipcRenderer.invoke(CHANNELS.presetList, { workspaceId }),
    save: (workspaceId, name, settings) =>
      ipcRenderer.invoke(CHANNELS.presetSave, { workspaceId, name, settings }),
    delete: (workspaceId, presetId) =>
      ipcRenderer.invoke(CHANNELS.presetDelete, { workspaceId, presetId })
  },
  settings: {
    update: (workspaceId, patch) =>
      ipcRenderer.invoke(CHANNELS.settingsUpdate, { workspaceId, patch })
  },
  env: {
    listProfiles: (workspaceId) =>
      ipcRenderer.invoke(CHANNELS.envListProfiles, { workspaceId })
  },
  report: {
    get: (runId) => ipcRenderer.invoke(CHANNELS.reportGet, { runId }),
    openNative: (runId) => ipcRenderer.invoke(CHANNELS.reportOpenNative, { runId })
  },
  llm: {
    getConfig: () => ipcRenderer.invoke(CHANNELS.llmGetConfig),
    setConfig: (settings, apiKey) =>
      ipcRenderer.invoke(CHANNELS.llmSetConfig, { settings, apiKey }),
    test: () => ipcRenderer.invoke(CHANNELS.llmTest),
    preview: (runId) => ipcRenderer.invoke(CHANNELS.llmPreview, { runId }),
    analyze: (runId, digest) => ipcRenderer.invoke(CHANNELS.llmAnalyze, { runId, digest }),
    cancel: () => ipcRenderer.invoke(CHANNELS.llmCancel),
    onProgress: (callback) => subscribe(CHANNELS.llmProgress, callback)
  },
  run: {
    start: (workspaceId, settings, targets = []) =>
      ipcRenderer.invoke(CHANNELS.runStart, { workspaceId, settings, targets }),
    cancel: (runId) => ipcRenderer.invoke(CHANNELS.runCancel, { runId }),
    getActive: () => ipcRenderer.invoke(CHANNELS.runGetActive),
    onOutput: (callback) => subscribe(CHANNELS.runOutput, callback),
    onStatus: (callback) => subscribe(CHANNELS.runStatus, callback)
  }
}

contextBridge.exposeInMainWorld('playRun', api)
