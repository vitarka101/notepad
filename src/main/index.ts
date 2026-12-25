import { app, BrowserWindow, ipcMain } from 'electron'
import { setAppMenu, showContextMenu } from './menu'
import { createWindow } from './window'

ipcMain.on('window:set-opacity', (event, opacity: unknown) => {
  if (typeof opacity !== 'number' || !Number.isFinite(opacity)) return
  BrowserWindow.fromWebContents(event.sender)?.setOpacity(Math.min(Math.max(opacity, 0.3), 1))
})

// `forward`: the page still hears mouse movement, so it can notice the pointer over its unfreeze button.
ipcMain.on('window:set-click-through', (event, on: unknown) => {
  if (typeof on !== 'boolean') return
  BrowserWindow.fromWebContents(event.sender)?.setIgnoreMouseEvents(on, { forward: true })
})

app.on('browser-window-created', (_event, window) => {
  window.webContents.on('context-menu', () => showContextMenu(window))
})

app.whenReady().then(() => {
  setAppMenu()
  createWindow()
})
