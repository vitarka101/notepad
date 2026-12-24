import { useEffect, useState } from 'react'
import { BackgroundPicker } from './BackgroundPicker'
import { textColorFor } from './color'
import { Editor } from './Editor'
import { OpacitySlider } from './OpacitySlider'
import { StatusBar } from './StatusBar'

export function App() {
  const [text, setText] = useState('')
  const [opacity, setOpacity] = useState(1)
  const [background, setBackground] = useState<string | null>(null)

  useEffect(() => {
    document.body.style.backgroundColor = background ?? ''
    document.body.style.color = background ? textColorFor(background) : ''
  }, [background])

  function changeOpacity(value: number) {
    setOpacity(value)
    window.api.setOpacity(value)
  }

  return (
    <>
      <OpacitySlider value={opacity} onChange={changeOpacity} />
      <BackgroundPicker value={background} onChange={setBackground} />
      <Editor text={text} onChange={setText} />
      <StatusBar text={text} />
    </>
  )
}
