import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { MenuEvent } from '../shared/menu-events'

const isMac = process.platform === 'darwin'

export const settings = { floatOnTop: true, overFullScreen: false }

type WindowAction = (window: BrowserWindow) => void

function onWindow(action: WindowAction): MenuItemConstructorOptions['click'] {
  return (_item, window) => {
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

function viewItems(): MenuItemConstructorOptions[] {
  return [
    {
      label: 'Float on Top',
      type: 'checkbox',
      checked: settings.floatOnTop,
      accelerator: 'CmdOrCtrl+Shift+T',
      click: onWindow((window) => setFloatOnTop(window, !settings.floatOnTop)),
    },
    ...(isMac
      ? [
          {
            label: 'Show Over Full-Screen Apps',
            type: 'checkbox' as const,
            checked: settings.overFullScreen,
            enabled: settings.floatOnTop,
            click: onWindow((window) => setOverFullScreen(window, !settings.overFullScreen)),
          },
        ]
      : []),
    { type: 'separator' },
    {
      label: 'Background Color…',
      click: onWindow((window) => sendMenuEvent(window, MenuEvent.PickBackground)),
    },
    {
      label: 'Reset Background',
      click: onWindow((window) => sendMenuEvent(window, MenuEvent.ResetBackground)),
    },
  ]
}

export function setAppMenu() {
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' } as const] : []),
    { role: 'fileMenu' },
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
    ...viewItems(),
  ]

  Menu.buildFromTemplate(template).popup({ window })
}
