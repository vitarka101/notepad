import { randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { startRelay } from './relay-server'
import { serveFiles } from './web-server'

const port = 1234

export const sharing: { link?: string; stop?: () => void } = {}

export async function startSharing() {
  sharing.stop = await startRelay(port, serveFiles(join(__dirname, '../renderer')))
  sharing.link = `http://${wifiAddress()}:${port}/#room=${randomUUID()}`
}

export function stopSharing() {
  sharing.stop?.()
  delete sharing.stop
  delete sharing.link
}

// This Mac's address on the local network (e.g. 192.168.1.20), so others on the Wi-Fi can connect.
function wifiAddress() {
  const addresses = Object.values(networkInterfaces()).flat()
  return addresses.find((a) => a?.family === 'IPv4' && !a.internal)?.address ?? 'localhost'
}
