import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const isDev = process.env.NODE_ENV === 'development'
const __dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * 创建主窗口并加载页面
 */
async function createWindow(): Promise<void> {
  const win = new BrowserWindow({
    width: 1024,
    height: 720,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (isDev) {
    await win.loadURL('http://localhost:5173')
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    await win.loadFile(path.join(__dirname, 'renderer', 'index.html'))
  }
}

/**
 * 注册 IPC 处理器，提供系统信息查询
 */
function setupIPC(): void {
  ipcMain.handle('get-system-info', async () => {
    return {
      platform: os.platform(),
      release: os.release(),
      arch: os.arch(),
      cpus: os.cpus().length,
      memoryTotalGB: Math.round(os.totalmem() / 1024 / 1024 / 1024)
    }
  })
}

/**
 * 应用生命周期入口
 */
async function main(): Promise<void> {
  setupIPC()
  await app.whenReady()
  await createWindow()

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow()
    }
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

main().catch((err) => {
  console.error(err)
  app.quit()
})
