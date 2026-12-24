import styles from './StatusBar.module.css'

export function StatusBar({ text }: { text: string }) {
  return (
    <div className={styles.statusBar}>
      Lines: {text.split('\n').length} · Characters: {text.length}
    </div>
  )
}
