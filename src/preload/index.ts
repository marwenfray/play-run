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
    listTests: (id) => ipcRenderer.invoke(CHANNELS.workspaceListTests, { id })
  },
  run: {
    start: (workspaceId, options) =>
      ipcRenderer.invoke(CHANNELS.runStart, { workspaceId, options }),
    cancel: (runId) => ipcRenderer.invoke(CHANNELS.runCancel, { runId }),
    getActive: () => ipcRenderer.invoke(CHANNELS.runGetActive),
    onOutput: (callback) => subscribe(CHANNELS.runOutput, callback),
    onStatus: (callback) => subscribe(CHANNELS.runStatus, callback)
  }
}

contextBridge.exposeInMainWorld('playRun', api)
