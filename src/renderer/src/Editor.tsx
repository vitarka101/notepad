import styles from './Editor.module.css'

type EditorProps = {
  text: string
  onChange: (text: string) => void
}

export function Editor({ text, onChange }: EditorProps) {
  return (
    <textarea className={styles.editor} value={text} onChange={(e) => onChange(e.target.value)} />
  )
}
