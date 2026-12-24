import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'

ipcMain.on('window:set-opacity', (event, opacity: unknown) => {
  if (typeof opacity !== 'number' || !Number.isFinite(opacity)) return
  BrowserWindow.fromWebContents(event.sender)?.setOpacity(Math.min(Math.max(opacity, 0.3), 1))
})

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: { preload: join(__dirname, '../preload/index.js') },
  })
  const devServerUrl = process.env.ELECTRON_RENDERER_URL

  if (devServerUrl) win.loadURL(devServerUrl)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
})
