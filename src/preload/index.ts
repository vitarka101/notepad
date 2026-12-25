import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Api } from '../shared/api'

const api: Api = {
  setOpacity: (opacity) => ipcRenderer.send('window:set-opacity', opacity),
  pickerClosed: () => ipcRenderer.send('window:picker-closed'),
  setClickThrough: (on) => ipcRenderer.send('window:set-click-through', on),
  onSharingChanged: (callback) => {
    const listener = (_event: IpcRendererEvent, link: string | null) => callback(link)
    ipcRenderer.on('sharing:changed', listener)
    return () => ipcRenderer.removeListener('sharing:changed', listener)
  },
}

contextBridge.exposeInMainWorld('api', api)
