import type { Ref } from 'react'
import styles from './Editor.module.css'

type EditorProps = {
  text: string
  onChange: (text: string) => void
  ref?: Ref<HTMLTextAreaElement>
}

export function Editor({ text, onChange, ref }: EditorProps) {
  return (
    <textarea
      ref={ref}
      className={styles.editor}
      value={text}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
