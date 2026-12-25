import Collaboration from '@tiptap/extension-collaboration'
import Image from '@tiptap/extension-image'
import { useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect } from 'react'
import { WebsocketProvider } from 'y-websocket'
import * as Y from 'yjs'
import { insertImages } from './images'

const doc = new Y.Doc()

// Tiptap's resizable image only applies sizes from its own drag handles. When someone else resizes
// an image, only the document changes, so also apply the document's width/height to the picture.
const SharedImage = Image.extend({
  addNodeView() {
    const createView = this.parent?.()
    if (!createView) return null
    return (props) => {
      const view = createView(props)
      const update = view.update?.bind(view)
      view.update = (node, ...rest) => {
        const updated = update?.(node, ...rest) ?? false
        const img = view.dom instanceof HTMLElement ? view.dom.querySelector('img') : null
        if (updated && img) {
          img.style.width = node.attrs.width ? `${node.attrs.width}px` : ''
          img.style.height = node.attrs.height ? `${node.attrs.height}px` : ''
        }
        return updated
      }
      return view
    }
  },
})

// The note is a rich-text editor (Tiptap) whose content lives in a Yjs document, so it can be
// shared. While there's a share link, the document is synced with that room through the relay.
export function useNoteEditor(shareLink: string | null) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ undoRedo: false }), // Collaboration brings its own undo (yours only)
      SharedImage.configure({
        allowBase64: true,
        resize: {
          enabled: true,
          directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
          alwaysPreserveAspectRatio: true,
          minWidth: 40,
          minHeight: 40,
        },
      }),
      Collaboration.configure({ document: doc, field: 'note' }),
    ],
    editorProps: {
      handlePaste: (view, event) => insertImages(view, event.clipboardData?.files),
      handleDrop: (view, event) => {
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })
        return insertImages(view, event.dataTransfer?.files, at?.pos)
      },
    },
  })

  useEffect(() => {
    if (!shareLink) return
    const { protocol, host, hash } = new URL(shareLink)
    const room = new URLSearchParams(hash.slice(1)).get('room')
    if (!room) return
    const server = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}` // encrypted page → encrypted socket
    const provider = new WebsocketProvider(server, room, doc)
    return () => provider.destroy()
  }, [shareLink])

  return editor
}
