import type { EditorView } from '@tiptap/pm/view'

// Insert pasted or dropped image files into the note: at `pos`, or where the cursor is.
// Returns true if there were images, so the editor skips its normal paste/drop handling.
export function insertImages(view: EditorView, files: FileList | undefined, pos?: number) {
  const images = [...(files ?? [])].filter((file) => file.type.startsWith('image/'))
  for (const file of images) {
    shrink(file).then((attrs) => {
      const image = view.state.schema.nodes.image.create(attrs)
      const { tr } = view.state
      view.dispatch(pos === undefined ? tr.replaceSelectionWith(image) : tr.insert(pos, image))
    })
  }
  return images.length > 0
}

// Screenshots can be several MB. Images are stored inside the shared document and sent to
// everyone, so scale them down and compress them first.
async function shrink(file: File, maxWidth = 1600) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / bitmap.width)
  const canvas = new OffscreenCanvas(
    Math.round(bitmap.width * scale),
    Math.round(bitmap.height * scale),
  )
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 })
  const src = await new Promise<string>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(blob)
  })
  const width = Math.min(canvas.width, 480) // a comfortable starting size; drag a corner to resize
  return { src, width, height: Math.round((width * canvas.height) / canvas.width) }
}
