import { useEditorState } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { BackgroundPicker } from './BackgroundPicker'
import { textColorFor } from './color'
import { Editor } from './Editor'
import { FreezeButton } from './FreezeButton'
import { OpacitySlider } from './OpacitySlider'
import { StatusBar } from './StatusBar'
import { useNoteEditor } from './useNoteEditor'

export function App() {
  // In the app: a joined window gets the link as ?join=…, and main sends it when you start sharing.
  // In a browser, we were opened via the link itself.
  const [shareLink, setShareLink] = useState(
    window.api ? new URLSearchParams(location.search).get('join') : location.href,
  )
  const editor = useNoteEditor(shareLink)
  const text = useEditorState({
    editor,
    selector: ({ editor }) => editor.getText({ blockSeparator: '\n' }),
  })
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
      {window.api && <FreezeButton />}
      <BackgroundPicker value={background} onChange={setBackground} />
      <Editor editor={editor} />
      <StatusBar text={text} />
    </>
  )
}
