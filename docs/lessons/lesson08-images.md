# Lesson 8 — Images in the note

**Goal:** paste (or drop) a screenshot into the note, drag a corner to resize it,
and see it appear live for everyone in a shared note. Opacity, background color,
Float on Top, full-screen mode, the right-click menu and sharing all keep working.

---

## 1. Why the textarea had to go

A `<textarea>` holds **plain text only**: one string. There's nowhere to put a
picture, so pasting a screenshot did nothing.

To mix text and images we need a **rich-text editor**: a document made of
**blocks** (paragraphs, images, lists…), not one string.

|                     | `<textarea>` | Rich-text editor                                                   |
| ------------------- | ------------ | ------------------------------------------------------------------ |
| Content             | One string   | A tree of blocks: paragraph → text, image…                         |
| Python analogy      | `note: str`  | `note: list[Paragraph \| Image]`                                   |
| Images, bold, lists | ❌           | ✅                                                                 |
| Built on            | The browser  | `contenteditable` (the browser's "editable HTML" mode) + a library |

### Why Tiptap

Raw `contenteditable` is notoriously buggy across browsers, so everyone uses a
library. The industry standard stack:

```
Tiptap         ← friendly API + React integration (what we write against)
  └─ ProseMirror  ← the engine: document model, editing, paste/drop handling
       └─ y-prosemirror (@tiptap/y-tiptap) ← official binding to Yjs
```

Used by GitLab, Axios, Substack-style editors and many Notion-like apps. All MIT.

**The big win for us:** Tiptap has an **official Yjs binding**. In Lesson 7 we
wrote our own textarea ↔ Yjs code (`applyChange`, `moveIndex`, `flushSync`).
That whole file is now **deleted** and replaced by tested library code, which
also handles remote cursors, images and undo correctly.

### Packages added (all checked: MIT, peers satisfied, one copy of `yjs`)

| Package                                               | Role                                              |
| ----------------------------------------------------- | ------------------------------------------------- |
| `@tiptap/react`                                       | `useEditor` hook + `<EditorContent>` component    |
| `@tiptap/core`, `@tiptap/pm`                          | The core and the ProseMirror engine               |
| `@tiptap/starter-kit`                                 | Paragraphs, bold, italic, lists, headings…        |
| `@tiptap/extension-image`                             | The image block, with **built-in resize handles** |
| `@tiptap/extension-collaboration`, `@tiptap/y-tiptap` | The Yjs binding                                   |

**Only one `yjs` copy:** `npm ls yjs` shows every package uses the same
`yjs@13.6.33`. Two copies would break syncing (Yjs checks object identity),
a classic bug with CRDT libraries.

---

## 2. The editor hook: `src/renderer/src/useNoteEditor.ts`

Replaces `useSharedText.ts`.

```ts
const doc = new Y.Doc()

export function useNoteEditor(shareLink: string | null) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ undoRedo: false }), // Collaboration brings its own undo (yours only)
      SharedImage.configure({
        allowBase64: true,
        resize: {
          enabled: true,
          directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
          alwaysPreserveAspectRatio: true,
          minWidth: 40,
          minHeight: 40,
        },
      }),
      Collaboration.configure({ document: doc, field: 'note' }),
    ],
    editorProps: {
      handlePaste: (view, event) => insertImages(view, event.clipboardData?.files),
      handleDrop: (view, event) => {
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })
        return insertImages(view, event.dataTransfer?.files, at?.pos)
      },
    },
  })
  // …the same WebsocketProvider effect as Lesson 7…
  return editor
}
```

| Code                                                        | Meaning                                                                                                                                      |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `useEditor({ extensions })`                                 | Create the editor once; Tiptap is built from **extensions** (plugins). Python: like Flask blueprints                                         |
| `undoRedo: false`                                           | Turn off the normal undo. In a shared note it would undo **your friend's** typing too. Collaboration's undo only undoes **your own** changes |
| `allowBase64: true`                                         | Allow images stored as `data:image/webp;base64,…` text (see §3)                                                                              |
| `resize: {…}`                                               | Show drag handles on the 4 corners; keep the shape (aspect ratio); never smaller than 40 px                                                  |
| `Collaboration.configure({ document: doc, field: 'note' })` | The editor's content **is** the Yjs document. No manual syncing code at all                                                                  |
| `handlePaste` / `handleDrop`                                | ProseMirror asks us first. Return `true` = "I handled it" (images); `false` = do the normal thing (text)                                     |
| `posAtCoords`                                               | Turn the mouse position into a document position, so a dropped image lands where you dropped it                                              |

The **share link effect** (connect to the room with `WebsocketProvider`) is
unchanged from Lesson 7. That's the payoff of a CRDT: the network layer doesn't
care whether the document holds text or images.

### A fix on top of Tiptap: `SharedImage`

Testing found a bug: when **your friend** resized an image, your copy got the new
size in the document, but the picture on screen stayed the same size. Tiptap's
image only applies sizes from **its own** drag handles. So we extend it:

```ts
const SharedImage = Image.extend({
  addNodeView() {
    const createView = this.parent?.()
    if (!createView) return null
    return (props) => {
      const view = createView(props)
      const update = view.update?.bind(view)
      view.update = (node, ...rest) => {
        const updated = update?.(node, ...rest) ?? false
        const img = view.dom instanceof HTMLElement ? view.dom.querySelector('img') : null
        if (updated && img) {
          img.style.width = node.attrs.width ? `${node.attrs.width}px` : ''
          img.style.height = node.attrs.height ? `${node.attrs.height}px` : ''
        }
        return updated
      }
      return view
    }
  },
})
```

| Code                        | Meaning                                                                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `Image.extend({…})`         | Make a variant of the image extension. Python: `class SharedImage(Image)`                                                              |
| `this.parent?.()`           | Call the original `addNodeView`. Python: `super().add_node_view()`                                                                     |
| node view                   | The object that draws one image on screen and keeps it up to date                                                                      |
| `view.update = (node) => …` | Wrap the original `update` (a **decorator**, in Python terms): run it, then also copy the document's `width`/`height` onto the `<img>` |

---

## 3. Pasting an image: `src/renderer/src/images.ts`

```ts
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
```

| Code                                      | Meaning                                                                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `[...(files ?? [])]`                      | Turn the browser's `FileList` into a normal array. Python: `list(files or [])`                                             |
| `.filter(… 'image/')`                     | Only image files (`image/png`, `image/jpeg`…)                                                                              |
| `schema.nodes.image.create(attrs)`        | Build an image **block** for the document                                                                                  |
| `tr` (transaction)                        | A batch of changes. ProseMirror never edits in place; you describe a change and `dispatch` it. Like a database transaction |
| `replaceSelectionWith` / `insert(pos, …)` | Paste: at the cursor. Drop: where the mouse was                                                                            |
| `return images.length > 0`                | No images? Return `false` so normal text paste still works                                                                 |

### Where is the image stored?

Inside the document itself, as a **data URL**: the image's bytes written as text
(`data:image/webp;base64,UklGR…`). No file server, no upload, and it syncs
through the same relay as the text.

**The catch: size.** A Retina screenshot can be 2–5 MB, and every byte goes to
every person in the room. So `shrink` makes it smaller first:

```ts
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
```

| Code                                                   | Meaning                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `createImageBitmap(file)`                              | Decode the image (PNG, JPEG…) into pixels                                                                           |
| `scale = Math.min(1, 1600 / width)`                    | Shrink wide images to 1600 px; never enlarge small ones                                                             |
| `OffscreenCanvas` + `drawImage`                        | Draw the pixels at the new size on an invisible canvas. Python: Pillow's `img.resize(…)`                            |
| `convertToBlob({ type: 'image/webp', quality: 0.85 })` | Save as **WebP**, a modern format, much smaller than PNG for screenshots. Python: `img.save(f, "WEBP", quality=85)` |
| `FileReader.readAsDataURL`                             | Bytes → `data:image/webp;base64,…` text. Wrapped in a `Promise` because `FileReader` uses old-style callbacks       |
| `width: Math.min(…, 480)`                              | Start at most 480 px wide on screen; the file keeps full quality for enlarging                                      |

**Industry note:** large apps (Notion, Slack) upload images to a file server and
store only a URL in the document. For a peer-to-peer note without a server,
data URLs are the simple, standard choice.

---

## 4. Smaller changes

**`Editor.tsx`**: now just shows the Tiptap editor:

```tsx
export function Editor({ editor }: { editor: TiptapEditor }) {
  return <EditorContent editor={editor} className={styles.editor} />
}
```

**`App.tsx`**: the status bar still counts lines and characters. Instead of a
`text` state, we **select** it from the editor:

```tsx
const editor = useNoteEditor(shareLink)
const text = useEditorState({
  editor,
  selector: ({ editor }) => editor.getText({ blockSeparator: '\n' }),
})
```

`useEditorState` re-renders only when the selected value changes, so the status
bar stays cheap even with big images in the note.

**`Editor.module.css`**: the editing area is still transparent (background color
shows through). Handles are styled by us, because Tiptap only positions them:

```css
.editor :global([data-resize-handle]) {
  width: 10px;
  height: 10px;
  margin: -5px;
  background: #3b82f6;
  border: 1px solid white;
  border-radius: 2px;
  opacity: 0;
}
.editor :global([data-resize-wrapper]:hover [data-resize-handle]) {
  opacity: 1;
}
```

`:global(…)` = "this class name comes from Tiptap, don't rename it" (CSS
Modules normally rename classes to keep them private to a component).

**`index.html` Content-Security-Policy**: add `img-src 'self' data:`, so
pictures stored as data URLs are allowed. Scripts stay `'self'` only. Also an
empty tab icon (`<link rel="icon" href="data:,">`), so the browser stops asking
the relay for `/favicon.ico` (it showed up as a 404 error in testing).

---

## 5. Test

```
1 app paste         → pasted 89 KB png 3000x1500
  app images        → webp, 3 KB, stored 1600x800, shown 480x240 | status: Lines: 3 · Characters: 19
2 app text after    → "Screenshot below:\n\nafter the image"
3 drag corner −200  → shown 280x140
4 Start Sharing     → http://<wifi-ip>:1234/#room=<room>
5 browser joins     → image shown 280x140, same text
6 app resizes +100  → app 380x190 | browser 380x190
6b browser −80      → browser 300x150 | app 300x150
7 browser paste     → app now has both images
8 text synced       → app: "…after the image (browser cursor at end)\n\n + typed in browser"
9 window features   → background color applied, editor transparent, opacity slider present
9b Cmd+Z            → removed my "UNDO-ME", kept my friend's typing
10 errors           → app: none | browser: none
```

| Check                                           | Result                           |
| ----------------------------------------------- | -------------------------------- |
| Paste shrinks a 3000 px PNG to a small WebP     | ✅                               |
| Drag a corner to resize, aspect ratio kept      | ✅                               |
| Images and sizes sync both ways (app ↔ browser) | ✅ (after the `SharedImage` fix) |
| Text still syncs                                | ✅                               |
| Background color, opacity slider still work     | ✅                               |
| Undo only undoes **your** edits                 | ✅                               |

### Try it

1. `npm run build` (browser guests get the built version), then `npm run dev`.
2. Take a screenshot to the clipboard: **Cmd+Ctrl+Shift+4**.
3. Click in the note and press **Cmd+V**. Hover the image and drag a blue corner.
4. Or drag an image file from Finder into the note.

**Bonus:** rich text came for free: **Cmd+B** bold, **Cmd+I** italic, `# ` +
space for a heading, `- ` + space for a list.

### Known limits

- Notes still aren't saved to disk (M3), so images vanish when you close the window.
- Many large images make the shared document heavy; every guest downloads it all.
- The bundle grew from ~0.9 MB to ~1.9 MB (the editor engine). Fine for a desktop app.

---

## 6. Bugs found while using it

### The opacity slider stopped working once an image was added

The slider floats over the top-right corner (`position: fixed`). Tiptap wraps
each image in a `position: relative` box, and the browser draws positioned
elements in page order: the image comes **after** the slider in the page, so it
was drawn **on top** and caught the clicks.

Fix, in `OpacitySlider.module.css`:

```css
z-index: 1; /* stay above the note's content (images are positioned and would cover it) */
```

`z-index` = the order of sheets in a stack: higher is on top. Test: with an
image under the slider, the element at the slider's position is the slider, and
clicking it changed the window opacity to 0.45.

### Right-click → Start Sharing needed several clicks (with Float on Top)

Not caused by images, but found now. Menu items call `onWindow(action)`, which
acts on the window Electron passes to `click`: the **focused** window.

With Float on Top you're usually working in **another app**. Right-clicking the
floating note opens its menu **without focusing the note**, so Electron passes
`undefined` and the action silently did nothing. Only after the note happened to
become focused did a click work.

The right-click menu **knows** its window, so it now passes it along:

```ts
// Runs `action` on a window: `target` if given (the right-click menu knows its window), else the
// focused one. A floating note can be right-clicked while another app is in use, so it may not be focused.
function onWindow(
  action: WindowAction,
  target?: BrowserWindow,
): MenuItemConstructorOptions['click'] {
  return (_item, focused) => {
    const window = target ?? focused
    if (window instanceof BrowserWindow) action(window)
  }
}
```

`viewItems(target?)` and `sharingItems(target?)` hand `target` to every
`onWindow`, and `showContextMenu(window)` calls `viewItems(window)` and
`sharingItems(window)`. The top-bar menu passes nothing, so it keeps using the
focused window.

`target ?? focused`: `??` means "use the left side unless it's `null` or
`undefined`". Python: `target if target is not None else focused`.

Test, clicking the right-click menu of an **unfocused** note:

```
OLD: Start Sharing → menu still "Start Sharing" | Float on Top → still on
NEW: Start Sharing → menu now  "Stop Sharing"   | Float on Top → turned off
```

---

## 7. Freeze button (click-through)

A small dot at the top right: **red** = normal, **green** = frozen. It sits left of the opacity slider. Click it and
the note **freezes**: it keeps hovering on screen, but clicks, scrolling and the
pointer go **through** it to the window underneath. Useful with low opacity:
read your note while working in the app below it.

### The Electron API

```ts
window.setIgnoreMouseEvents(true, { forward: true })
```

| Part                         | Meaning                                                                |
| ---------------------------- | ---------------------------------------------------------------------- |
| `setIgnoreMouseEvents(true)` | The OS sends mouse clicks to whatever is **below** this window         |
| `{ forward: true }`          | …but still tell the page where the mouse **moves** (macOS and Windows) |

**The catch:** a window that ignores clicks can't be clicked, so how do you
unfreeze it? That's what `forward` is for. The page still sees the pointer
arrive over the button (`mouseenter`), switches clicks back on just while it's
there, and off again when it leaves (`mouseleave`). This is the standard pattern
for click-through overlays.

### The pieces (same IPC pattern as opacity, Lesson 5)

`src/shared/api.ts` + `src/preload/index.ts`:

```ts
// true = clicks pass through the window to whatever is underneath (it only hovers there)
setClickThrough: (on: boolean) => void
// preload:
setClickThrough: (on) => ipcRenderer.send('window:set-click-through', on),
```

`src/main/index.ts`, checking the untrusted input first:

```ts
ipcMain.on('window:set-click-through', (event, on: unknown) => {
  if (typeof on !== 'boolean') return
  BrowserWindow.fromWebContents(event.sender)?.setIgnoreMouseEvents(on, { forward: true })
})
```

`src/renderer/src/FreezeButton.tsx`:

```tsx
export function FreezeButton() {
  const [frozen, setFrozen] = useState(false)

  function toggle() {
    setFrozen(!frozen)
    // Unfreeze now. When freezing, wait until the pointer leaves the button (onMouseLeave).
    if (frozen) window.api?.setClickThrough(false)
  }

  return (
    <button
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
```

| Code                                            | Meaning                                                                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useState(false)`                               | Only this button needs to know, so the state lives here (the closest common parent is the button itself)                                                        |
| `if (frozen) …setClickThrough(false)`           | `frozen` is still the **old** value here: if it was frozen, we're unfreezing                                                                                    |
| Why not freeze immediately on click?            | The pointer is still over the button. Freezing then would make your next click go through, so you couldn't undo it. Freezing starts when the pointer **leaves** |
| `frozen && window.api?.…`                       | Only while frozen. `a && b` runs `b` only if `a` is true. Python: `if frozen: …`                                                                                |
| `data-frozen`, `aria-pressed`                   | For the CSS (blue when frozen) and screen readers ("toggle button, pressed")                                                                                    |
| `{window.api && <FreezeButton />}` in `App.tsx` | Like the slider: app only, hidden for browser guests                                                                                                            |

### Test (real app; the main process records each call)

```
2 click it → freeze                → window: (no change)        | button: green
3 move away (over the note)        → window: FROZEN(forward)    | button: green
4 move back over the button        → window: clickable(forward) | button: green
5 move away again                  → window: FROZEN(forward)    | button: green
6 come back and click → unfreeze   → window: clickable(forward) | button: red
7 move away                        → window: (no change)        (stays clickable)
```

**Limits:** Linux doesn't support `forward`, so there you couldn't unfreeze with
the button. And while frozen, the note can't be typed in, by design.
