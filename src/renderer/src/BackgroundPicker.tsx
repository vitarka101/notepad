import { useEffect, useRef } from 'react'
import { MenuEvent } from '../../shared/menu-events'

type BackgroundPickerProps = {
  value: string | null
  onChange: (color: string | null) => void
}

export function BackgroundPicker({ value, onChange }: BackgroundPickerProps) {
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const pick = () => input.current?.showPicker()
    const reset = () => onChange(null)
    window.addEventListener(MenuEvent.PickBackground, pick)
    window.addEventListener(MenuEvent.ResetBackground, reset)
    return () => {
      window.removeEventListener(MenuEvent.PickBackground, pick)
      window.removeEventListener(MenuEvent.ResetBackground, reset)
    }
  }, [onChange])

  return (
    <input
      ref={input}
      type="color"
      hidden
      value={value ?? '#ffffff'}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
