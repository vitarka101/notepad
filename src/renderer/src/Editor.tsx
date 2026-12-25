import { EditorContent, type Editor as TiptapEditor } from '@tiptap/react'
import styles from './Editor.module.css'

export function Editor({ editor }: { editor: TiptapEditor }) {
  return <EditorContent editor={editor} className={styles.editor} />
}
