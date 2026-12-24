import { useState } from 'react'
import { Editor } from './Editor'
import { StatusBar } from './StatusBar'

export function App() {
  const [text, setText] = useState('')

  return (
    <>
      <Editor text={text} onChange={setText} />
      <StatusBar text={text} />
    </>
  )
}
