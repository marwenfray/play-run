import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, Menu, session } from 'electron'
import { createPresetStore, createWorkspaceRegistry, listTests, startRun } from '../core'
import { wrapHandler, type Register } from './ipc/handle'
import { registerRunHandlers } from './ipc/run'
import { registerSettingsHandlers } from './ipc/settings'
import { registerWorkspaceHandlers } from './ipc/workspace'
import { buildMenuTemplate } from './menu'
import { createListingManager } from './services/listing-manager'
import { createRunManager } from './services/run-manager'
import { buildWindowOptions } from './window'

let mainWindow: BrowserWindow | null = null

export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow(
    buildWindowOptions(join(import.meta.dirname, '../preload/index.cjs'))
  )

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => (mainWindow = null))

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void window.loadURL(devUrl)
  } else {
    void window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
  mainWindow = window
  return window
}

type Stoppable = { cancelAll(): Promise<void> }

function registerIpc(): Stoppable[] {
  const userData = app.getPath('userData')
  const registry = createWorkspaceRegistry(join(userData, 'workspaces.json'))
  const presets = createPresetStore(join(userData, 'presets.json'))
  const runs = createRunManager({
    startRun,
    runsDir: join(userData, 'runs'),
    emit: (channel, payload) => mainWindow?.webContents.send(channel, payload)
  })

  const listings = createListingManager(listTests)

  const register: Register = (channel, schema, fn) => {
    ipcMain.handle(
      channel,
      wrapHandler(
        schema,
        (event) => event.senderFrame !== null && event.senderFrame === mainWindow?.webContents.mainFrame,
        fn
      )
    )
  }
  registerWorkspaceHandlers(register, registry, listings, presets, () => mainWindow)
  registerRunHandlers(register, registry, runs, presets)
  registerSettingsHandlers(register, registry, presets)
  return [runs, listings]
}

/** Holds the quit until no test processes are left. */
function stopProcessesBeforeQuit(owners: Stoppable[]): void {
  let stopping = false
  let stopped = false
  app.on('before-quit', (event) => {
    if (stopped) return
    event.preventDefault()
    if (stopping) return
    stopping = true
    void Promise.all(owners.map((owner) => owner.cancelAll())).finally(() => {
      stopped = true
      app.quit()
    })
  })
}

void app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, done) => done(false))
  session.defaultSession.setPermissionCheckHandler(() => false)

  const menu = buildMenuTemplate(app.isPackaged, process.platform)
  if (menu) Menu.setApplicationMenu(Menu.buildFromTemplate(menu))
  stopProcessesBeforeQuit(registerIpc())
  createMainWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
