import {
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
} from 'electron'
import { MenuEvent } from '../shared/menu-events'
import { sharing, startSharing, stopSharing } from './sharing'
import { createWindow, settings } from './window'

const isMac = process.platform === 'darwin'

type WindowAction = (window: BrowserWindow) => void

// Runs `action` on a window: `target` if given (the right-click menu knows its window), else the
// focused one. A floating note can be right-clicked while another app is in use, so it may not be focused.
function onWindow(
  action: WindowAction,
  target?: BrowserWindow,
): MenuItemConstructorOptions['click'] {
  return (_item, focused) => {
    const window = target ?? focused
    if (window instanceof BrowserWindow) action(window)
  }
}

function sendMenuEvent(window: BrowserWindow, name: string) {
  window.webContents.executeJavaScript(`dispatchEvent(new Event('${name}'))`, true)
}

function setFloatOnTop(window: BrowserWindow, on: boolean) {
  settings.floatOnTop = on
  window.setAlwaysOnTop(on)
  if (!on && settings.overFullScreen) setOverFullScreen(window, false)
  else setAppMenu()
}

// macOS only lets a window float over other apps' full-screen spaces if the app hides its
// Dock icon and menu bar while this is on. The right-click menu keeps the settings reachable.
function setOverFullScreen(window: BrowserWindow, on: boolean) {
  settings.overFullScreen = on
  window.setAlwaysOnTop(settings.floatOnTop, on ? 'screen-saver' : 'floating')
  window.setVisibleOnAllWorkspaces(on, { visibleOnFullScreen: on })
  setAppMenu()
}

// The color panel opens below the "screen-saver" level, so it would be hidden behind the note.
// Lower the note while picking; the page tells us when picking is done, and we raise it again.
function pickBackground(window: BrowserWindow) {
  if (settings.overFullScreen) window.setAlwaysOnTop(true, 'floating')
  sendMenuEvent(window, MenuEvent.PickBackground)
}

ipcMain.on('window:picker-closed', (event) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (window && settings.overFullScreen) window.setAlwaysOnTop(settings.floatOnTop, 'screen-saver')
})

function viewItems(target?: BrowserWindow): MenuItemConstructorOptions[] {
  return [
    {
      label: 'Float on Top',
      type: 'checkbox',
      checked: settings.floatOnTop,
      accelerator: 'CmdOrCtrl+Shift+T',
      click: onWindow((window) => setFloatOnTop(window, !settings.floatOnTop), target),
    },
    ...(isMac
      ? [
          {
            label: 'Show Over Full-Screen Apps',
            type: 'checkbox' as const,
            checked: settings.overFullScreen,
            enabled: settings.floatOnTop,
            click: onWindow(
              (window) => setOverFullScreen(window, !settings.overFullScreen),
              target,
            ),
          },
        ]
      : []),
    { type: 'separator' },
    {
      label: 'Background Color…',
      click: onWindow(pickBackground, target),
    },
    {
      label: 'Reset Background',
      click: onWindow((window) => sendMenuEvent(window, MenuEvent.ResetBackground), target),
    },
  ]
}

function copyShareLink() {
  if (sharing.link) clipboard.writeText(sharing.link)
}

let sharedWindow: BrowserWindow | undefined // the window whose note is being shared

async function toggleSharing(window: BrowserWindow) {
  if (sharing.link) {
    stopSharing()
  } else {
    try {
      await startSharing()
      sharedWindow = window
      copyShareLink()
    } catch (error) {
      dialog.showErrorBox('Could not start sharing', String(error))
    }
  }
  if (sharedWindow && !sharedWindow.isDestroyed()) {
    sharedWindow.webContents.send('sharing:changed', sharing.link ?? null)
  }
  setAppMenu()
}

// A share link is an http(s) address with "#room=…". Anything else (e.g. a file:// path) is refused.
function parseShareLink(text: string) {
  const url = URL.parse(text.trim())
  const room = url && new URLSearchParams(url.hash.slice(1)).get('room')
  return url && room && ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
}

async function joinFromClipboard() {
  const link = parseShareLink(await clipboard.readText())
  if (!link)
    return dialog.showErrorBox('No share link on the clipboard', 'Copy a share link first.')
  createWindow(link)
}

function sharingItems(target?: BrowserWindow): MenuItemConstructorOptions[] {
  return [
    {
      label: sharing.link ? 'Stop Sharing' : 'Start Sharing',
      click: onWindow(toggleSharing, target),
    },
    { label: 'Copy Share Link', enabled: Boolean(sharing.link), click: copyShareLink },
    { label: 'Join Shared Note from Clipboard', click: joinFromClipboard },
  ]
}

export function setAppMenu() {
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' } as const] : []),
    {
      label: 'File',
      submenu: [
        ...sharingItems(),
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        ...viewItems(),
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

export function showContextMenu(window: BrowserWindow) {
  const template: MenuItemConstructorOptions[] = [
    { role: 'cut' },
    { role: 'copy' },
    { role: 'paste' },
    { role: 'selectAll' },
    { type: 'separator' },
    ...viewItems(window),
    { type: 'separator' },
    ...sharingItems(window),
  ]

  Menu.buildFromTemplate(template).popup({ window })
}
