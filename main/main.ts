import path from 'path'
import { app, ipcMain, powerSaveBlocker, net, Notification, shell, dialog, clipboard, nativeImage } from 'electron'
import serve from 'electron-serve'
import { createWindow } from './helpers/create-window'
import fs from 'fs'
import os from 'os'

// Load environment variables across dev and production packages
function loadEnvironment() {
  const candidateEnvPaths = [
    path.join(process.cwd(), '.env'),
    process.resourcesPath ? path.join(process.resourcesPath, '.env') : null,
    process.resourcesPath ? path.join(process.resourcesPath, 'app.asar.unpacked', '.env') : null,
    path.join(import.meta.dirname, '..', '.env'),
    path.join(import.meta.dirname, '.env'),
  ].filter(Boolean) as string[]

  for (const envPath of candidateEnvPaths) {
    if (fs.existsSync(envPath)) {
      try {
        if (typeof process.loadEnvFile === 'function') {
          process.loadEnvFile(envPath)
          console.log(`[main env] Loaded environment from: ${envPath}`)
          return
        }
      } catch (err) {
        console.warn(`[main env] Failed to load ${envPath}:`, err)
      }
    }
  }
}
loadEnvironment()

// --- Express API Server ---
import { startExpressServer } from './server/server.js'
import {
  ensureDatabaseFileReady,
  resolveDatabasePath,
  resolveDefaultBackupDir,
} from './server/config/storagePaths.js'
// --------------------------

const isProd = process.env.NODE_ENV === 'production'

const dbPath = resolveDatabasePath()
process.env.DATABASE_PATH = dbPath

// --- Database Initialization ---
function initializeDatabase() {
  try {
    const extraCandidates = isProd
      ? [
          path.join(process.resourcesPath, 'dev.db'),
          path.join(process.resourcesPath, 'prod-empty.db'),
          path.join(process.resourcesPath, 'app.asar.unpacked', 'dev.db'),
          path.join(import.meta.dirname, '..', 'dev.db'),
          path.join(import.meta.dirname, 'dev.db'),
        ]
      : [
          path.join(import.meta.dirname, '..', 'dev.db'),
          path.join(import.meta.dirname, 'dev.db'),
        ]
    ensureDatabaseFileReady(process.env.DATABASE_PATH!, extraCandidates)
    console.log("Database initialized on startup at:", process.env.DATABASE_PATH);
  } catch (error) {
    console.error("Failed to initialize database tables:", error);
  }
}
// -------------------------------

// --- Storage Limit Checker ---
let hasWarnedDiskSpace = false;
function startDiskSpaceMonitor() {
  const checkSpace = () => {
    fs.statfs(app.getPath('userData'), (err, stats) => {
      if (err) return;
      const availableBytes = stats.bavail * stats.bsize;
      const availableMB = availableBytes / (1024 * 1024);

      if (availableMB < 500) {
        if (!hasWarnedDiskSpace) {
          hasWarnedDiskSpace = true;
          new Notification({
            title: '⚠️ Storage Almost Full',
            body: `Only ${Math.round(availableMB)}MB remaining. Please free up space to ensure data is saved safely.`
          }).show();
        }
      } else {
        hasWarnedDiskSpace = false;
      }
    });
  };

  checkSpace();
  setInterval(checkSpace, 300 * 1000);
}
// ------------------------------

if (process.platform === 'win32') {
  app.setAppUserModelId(isProd ? 'com.vedayana.drawingpro' : process.execPath)
}

if (isProd) {
  serve({ directory: 'app' })
} else {
  app.setPath('userData', `${app.getPath('userData')} (development)`)
}

; (async () => {
  await app.whenReady()

  // 1. Sync the Database First!
  const userDataDir = app.getPath('userData')
  process.env.USER_DATA_DIR = userDataDir
  if (!process.env.DEFAULT_BACKUP_DIR) {
    process.env.DEFAULT_BACKUP_DIR = resolveDefaultBackupDir()
  }

  initializeDatabase()

  // 2. Start the background Express API Server
  startExpressServer()

  // Start the background disk space monitor
  startDiskSpaceMonitor()

  if (!net.isOnline()) {
    console.log('Starting in offline mode (no internet connection detected).')
  }

  powerSaveBlocker.start('prevent-app-suspension')

  const devIconPath = path.join(process.cwd(), 'resources', 'icon.png')
  const prodIconPath = path.join(process.resourcesPath || '', 'icon.png')
  const windowIcon = fs.existsSync(devIconPath)
    ? devIconPath
    : fs.existsSync(prodIconPath)
    ? prodIconPath
    : undefined

  if (process.platform === 'darwin' && windowIcon && app.dock) {
    app.dock.setIcon(windowIcon)
  }

  const mainWindow = createWindow('main', {
    width: 1000,
    height: 600,
    ...(windowIcon ? { icon: windowIcon } : {}),
    webPreferences: {
      preload: path.join(import.meta.dirname, 'preload.js'),
      webSecurity: false,
    },
  })

  if (isProd) {
    await mainWindow.loadURL('app://./')
  } else {
    const port = process.argv[2]
    await mainWindow.loadURL(`http://localhost:${port}/`)
    mainWindow.webContents.openDevTools()
  }
})()

ipcMain.on('request-server-status', (event) => {
  event.reply('server-Internat-status', {
    status: net.isOnline(),
  })
})

function getLocalIpAddress() {
  const interfaces = os.networkInterfaces()
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]!) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address
      }
    }
  }
  return '127.0.0.1'
}

ipcMain.on('request-local-ip', (event) => {
  event.reply('server-local-ip', {
    ip: getLocalIpAddress(),
    port: 49215
  })
})

ipcMain.on('open-external-url', (event, url) => {
  if (url) {
    shell.openExternal(url)
  }
})

ipcMain.on('show-notification', (_event, data: { title?: string; body?: string }) => {
  try {
    if (Notification.isSupported()) {
      new Notification({
        title: data?.title || '⏰ School Desk Reminder',
        body: data?.body || '',
      }).show()
    }
  } catch (err) {
    console.error('Failed to show notification via IPC:', err)
  }
})

ipcMain.on('restart-app', () => {
  app.relaunch()
  app.quit()
})

ipcMain.handle('select-backup-folder', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Safe Backup Folder',
    properties: ['openDirectory', 'createDirectory'],
  })
  if (result.canceled || !result.filePaths?.length) {
    return { canceled: true, path: null }
  }
  return { canceled: false, path: result.filePaths[0] }
})

ipcMain.handle('open-backup-folder', async (_event, folderPath?: string) => {
  const targetDir =
    typeof folderPath === 'string' && folderPath.trim()
      ? path.resolve(folderPath.trim())
      : resolveDefaultBackupDir()
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true })
  }
  const errorMessage = await shell.openPath(targetDir)
  return { success: !errorMessage, path: targetDir, error: errorMessage || null }
})

ipcMain.handle('copy-image-data-url', async (_event, dataUrl: string) => {
  try {
    if (!dataUrl || typeof dataUrl !== 'string') {
      return { success: false, error: 'Missing image data' }
    }
    const image = nativeImage.createFromDataURL(dataUrl)
    if (image.isEmpty()) {
      return { success: false, error: 'Invalid image data' }
    }
    clipboard.writeImage(image)
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to copy image' }
  }
})

app.on('window-all-closed', () => {
  app.quit()
})

process.on('uncaughtException', (error) => {
  console.error('Fatal error in Main Process:', error)
})

app.on('render-process-gone', (event, webContents, details) => {
  if (details.reason === 'crashed' || details.reason === 'oom') {
    console.error('Renderer process crashed! Relaunching...')
    app.relaunch()
    app.quit()
  }
})