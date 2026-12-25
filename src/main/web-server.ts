import { readFile } from 'node:fs/promises'
import type { RequestListener } from 'node:http'
import { extname, join, sep } from 'node:path'

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}

// Sends the built web version of the editor (out/renderer) to browser guests.
export function serveFiles(root: string): RequestListener {
  return async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    const file = join(root, pathname === '/' ? 'index.html' : pathname)
    const type = contentTypes[extname(file)]
    // Only files inside `root`, and only the types we expect: never e.g. "/../main/index.js".
    if (!file.startsWith(root + sep) || !type) return response.writeHead(404).end()
    try {
      const body = await readFile(file) // read first: if it fails, no "200 OK" has been sent yet
      response.writeHead(200, { 'Content-Type': type }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  }
}
