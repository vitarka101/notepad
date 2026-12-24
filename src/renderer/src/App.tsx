import { useState } from 'react'
import { Editor } from './Editor'
import { OpacitySlider } from './OpacitySlider'
import { StatusBar } from './StatusBar'

export function App() {
  const [text, setText] = useState('')
  const [opacity, setOpacity] = useState(1)

  function changeOpacity(value: number) {
    setOpacity(value)
    window.api.setOpacity(value)
  }

  return (
    <>
      <OpacitySlider value={opacity} onChange={changeOpacity} />
      <Editor text={text} onChange={setText} />
      <StatusBar text={text} />
    </>
  )
}
