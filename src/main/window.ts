import { join } from 'node:path'
import { BrowserWindow } from 'electron'

export const settings = { floatOnTop: true, overFullScreen: false }

// A note window. With `joinLink`, it opens that shared note instead of a note of its own.
export function createWindow(joinLink?: string) {
  const window = new BrowserWindow({
    width: 800,
    height: 600,
    alwaysOnTop: settings.floatOnTop,
    webPreferences: { preload: join(__dirname, '../preload/index.js') },
  })
  const search = joinLink ? `?join=${encodeURIComponent(joinLink)}` : ''
  const devServerUrl = process.env.ELECTRON_RENDERER_URL

  if (devServerUrl) window.loadURL(devServerUrl + search)
  else window.loadFile(join(__dirname, '../renderer/index.html'), { search })
}
