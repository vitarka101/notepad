import { useState } from 'react'
import styles from './FreezeButton.module.css'

// Freezes the window: it keeps hovering on screen, but clicks go through to the window underneath.
// Only this button stays clickable, so you can unfreeze: the window catches the mouse again
// while the pointer is over it.
export function FreezeButton() {
  const [frozen, setFrozen] = useState(false)

  function toggle() {
    setFrozen(!frozen)
    // Unfreeze now. When freezing, wait until the pointer leaves the button (onMouseLeave).
    if (frozen) window.api?.setClickThrough(false)
  }

  return (
    <button
      aria-label="Freeze"
      className={styles.button}
      data-frozen={frozen}
      aria-pressed={frozen}
      title={frozen ? 'Frozen: clicks pass through. Click to unfreeze' : 'Freeze (click-through)'}
      onClick={toggle}
      onMouseEnter={() => frozen && window.api?.setClickThrough(false)}
      onMouseLeave={() => frozen && window.api?.setClickThrough(true)}
    />
  )
}
