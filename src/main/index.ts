import { join } from 'node:path'
import { homedir } from 'node:os'
import { app, BrowserWindow, ipcMain, Menu, nativeTheme, session, shell } from 'electron'
import {
  createModelsStore,
  createPresetStore,
  createProvider,
  createWorkspaceRegistry,
  listTests,
  startRun
} from '../core'
import { CHANNELS } from '../shared/ipc'
import { wrapHandler, type Register } from './ipc/handle'
import { registerReportHandlers } from './ipc/report'
import { registerRunHandlers } from './ipc/run'
import { registerSettingsHandlers } from './ipc/settings'
import { registerThemeHandlers } from './ipc/theme'
import { registerWorkspaceHandlers } from './ipc/workspace'
import { buildMenuTemplate } from './menu'
import { createListingManager } from './services/listing-manager'
import { createReportService } from './services/report-service'
import { createRunManager } from './services/run-manager'
import { secretCodec } from './services/secret-codec'
import { buildWindowOptions } from './window'
// electron-vite copies the file into the build and gives its path.
import icon from '../../resources/icon.png?asset'

let mainWindow: BrowserWindow | null = null

export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow(
    buildWindowOptions(join(import.meta.dirname, '../preload/index.cjs'), icon)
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
  // Models and their keys live only in the app's data folder, never in a project or repo.
  const models = createModelsStore(
    join(userData, 'models.json'),
    secretCodec,
    join(userData, 'llm.json')
  )
  const reports = createReportService({
    runsDir: join(userData, 'runs'),
    models,
    createProvider,
    openPath: (path) => shell.openPath(path),
    emit: (event) => mainWindow?.webContents.send(CHANNELS.llmProgress, event),
    systemEnv: process.env,
    homeDir: homedir()
  })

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
  registerWorkspaceHandlers(register, registry, listings, () => mainWindow)
  registerRunHandlers(register, registry, runs)
  registerSettingsHandlers(register, registry, presets)
  registerReportHandlers(register, reports, models)
  registerThemeHandlers(register, (theme) => (nativeTheme.themeSource = theme))
  return [runs, listings, reports]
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
