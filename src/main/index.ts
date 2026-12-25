import { app, BrowserWindow, ipcMain } from 'electron'
import { setAppMenu, showContextMenu } from './menu'
import { createWindow } from './window'

ipcMain.on('window:set-opacity', (event, opacity: unknown) => {
  if (typeof opacity !== 'number' || !Number.isFinite(opacity)) return
  BrowserWindow.fromWebContents(event.sender)?.setOpacity(Math.min(Math.max(opacity, 0.3), 1))
})

app.on('browser-window-created', (_event, window) => {
  window.webContents.on('context-menu', () => showContextMenu(window))
})

app.whenReady().then(() => {
  setAppMenu()
  createWindow()
})
