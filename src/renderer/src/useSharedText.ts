import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { WebsocketProvider } from 'y-websocket'
import * as Y from 'yjs'

const doc = new Y.Doc()
const sharedText = doc.getText('note')

// The note's text lives in a Yjs document (so it can be shared); React state mirrors it.
// While there's a share link, it's synced with everyone in that room through the relay.
export function useSharedText(shareLink: string | null) {
  const [text, setText] = useState(sharedText.toString())

  useEffect(() => {
    // flushSync: show others' edits in the textarea immediately, before your next keystroke.
    // Otherwise applyChange would compare against stale text and erase their edit.
    const update = () => flushSync(() => setText(sharedText.toString()))
    sharedText.observe(update)
    return () => sharedText.unobserve(update)
  }, [])

  useEffect(() => {
    if (!shareLink) return
    const { host, hash } = new URL(shareLink)
    const room = new URLSearchParams(hash.slice(1)).get('room') ?? ''
    const provider = new WebsocketProvider(`ws://${host}`, room, doc)
    return () => provider.destroy()
  }, [shareLink])

  return [text, (next: string) => applyChange(sharedText, next)] as const
}

// Turn "the whole new text" into one small Yjs edit: keep the common start and end,
// replace only the middle. Typing "s" at the end of "cat" becomes insert(3, "s").
function applyChange(shared: Y.Text, next: string) {
  const prev = shared.toString()
  let start = 0
  while (start < prev.length && prev[start] === next[start]) start++
  const maxEnd = Math.min(prev.length, next.length) - start
  let end = 0
  while (end < maxEnd && prev.at(-1 - end) === next.at(-1 - end)) end++

  doc.transact(() => {
    shared.delete(start, prev.length - start - end)
    shared.insert(start, next.slice(start, next.length - end))
  })
}
