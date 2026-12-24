import styles from './OpacitySlider.module.css'

type OpacitySliderProps = {
  value: number
  onChange: (value: number) => void
}

export function OpacitySlider({ value, onChange }: OpacitySliderProps) {
  return (
    <input
      className={styles.slider}
      type="range"
      min={0.3}
      max={1}
      step={0.05}
      value={value}
      aria-label="Window opacity"
      title={`Opacity ${Math.round(value * 100)}%`}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}
