import { createServer, type RequestListener } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'

// A "dumb" relay: forwards every message to the other people in the same room (the URL path).
// It never reads the messages; each copy's CRDT (Yjs) does the merging.
// `onPage` answers normal web requests (e.g. a browser opening the share link).
export function startRelay(port: number, onPage?: RequestListener) {
  const server = createServer(onPage)
  const rooms = new Map<WebSocket, string | undefined>()

  const relay = new WebSocketServer({ server })

  relay.on('connection', (socket, request) => {
    rooms.set(socket, request.url)
    socket.on('close', () => rooms.delete(socket))
    socket.on('message', (data, isBinary) => {
      for (const [other, room] of rooms) {
        if (other !== socket && room === request.url && other.readyState === WebSocket.OPEN) {
          other.send(data, { binary: isBinary })
        }
      }
    })
  })

  return new Promise<() => void>((resolve, reject) => {
    relay.on('error', reject) // ws re-emits the server's errors (e.g. port in use) here
    server.listen(port, () =>
      resolve(() => {
        for (const socket of rooms.keys()) socket.terminate()
        server.close()
      }),
    )
  })
}
