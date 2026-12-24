import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/api'

const api: Api = {
  setOpacity: (opacity) => ipcRenderer.send('window:set-opacity', opacity),
}

contextBridge.exposeInMainWorld('api', api)
