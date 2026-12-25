import { useEffect, useState } from 'react'
import { BackgroundPicker } from './BackgroundPicker'
import { textColorFor } from './color'
import { Editor } from './Editor'
import { OpacitySlider } from './OpacitySlider'
import { StatusBar } from './StatusBar'
import { useSharedText } from './useSharedText'

export function App() {
  // In the app: a joined window gets the link as ?join=…, and main sends it when you start sharing.
  // In a browser, we were opened via the link itself.
  const [shareLink, setShareLink] = useState(
    window.api ? new URLSearchParams(location.search).get('join') : location.href,
  )
  const [text, setText, editorRef] = useSharedText(shareLink)
  const [opacity, setOpacity] = useState(1)
  const [background, setBackground] = useState<string | null>(null)

  useEffect(() => window.api?.onSharingChanged(setShareLink), [])

  useEffect(() => {
    document.body.style.backgroundColor = background ?? ''
    document.body.style.color = background ? textColorFor(background) : ''
  }, [background])

  function changeOpacity(value: number) {
    setOpacity(value)
    window.api?.setOpacity(value)
  }

  return (
    <>
      {window.api && <OpacitySlider value={opacity} onChange={changeOpacity} />}
      <BackgroundPicker value={background} onChange={setBackground} />
      <Editor ref={editorRef} text={text} onChange={setText} />
      <StatusBar text={text} />
    </>
  )
}
