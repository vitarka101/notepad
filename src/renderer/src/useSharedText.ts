import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { WebsocketProvider } from 'y-websocket'
import * as Y from 'yjs'

const doc = new Y.Doc()
const sharedText = doc.getText('note')

// The note's text lives in a Yjs document (so it can be shared); React state mirrors it.
// While there's a share link, it's synced with everyone in that room through the relay.
export function useSharedText(shareLink: string | null) {
  const [text, setText] = useState(sharedText.toString())
  const editorRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const update = (event: Y.YTextEvent) => {
      const editor = editorRef.current
      const start = editor?.selectionStart ?? 0
      const end = editor?.selectionEnd ?? 0
      // flushSync: show others' edits in the textarea immediately, before your next keystroke.
      // Otherwise applyChange would compare against stale text and erase their edit.
      flushSync(() => setText(sharedText.toString()))
      if (editor && !event.transaction.local) {
        const isSelection = start !== end
        editor.setSelectionRange(
          moveIndex(start, event.delta, isSelection),
          moveIndex(end, event.delta),
        )
      }
    }
    sharedText.observe(update)
    return () => sharedText.unobserve(update)
  }, [])

  useEffect(() => {
    if (!shareLink) return
    const { protocol, host, hash } = new URL(shareLink)
    const room = new URLSearchParams(hash.slice(1)).get('room')
    if (!room) return
    const server = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}` // encrypted page → encrypted socket
    const provider = new WebsocketProvider(server, room, doc)
    return () => provider.destroy()
  }, [shareLink])

  return [text, (next: string) => applyChange(sharedText, next), editorRef] as const
}

// Where a cursor position ends up after someone else's edit. The delta lists the edit as steps
// over the old text: retain (skip) n, insert "text", delete n. Text inserted exactly at `index`
// goes before it only if `pushedByInsertHere` (used for a selection's start, so it stays outside).
function moveIndex(index: number, delta: Y.YTextEvent['delta'], pushedByInsertHere = false) {
  let pos = 0
  let shift = 0
  for (const op of delta) {
    if (pos > index || (pos === index && !pushedByInsertHere)) break
    if (op.retain) pos += op.retain
    if (typeof op.insert === 'string') shift += op.insert.length
    if (op.delete) {
      shift -= Math.min(op.delete, index - pos)
      pos += op.delete
    }
  }
  return index + shift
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
