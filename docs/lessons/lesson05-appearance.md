# Lesson 5 — Appearance: window opacity and background color (M2.5)

> Goal: an **opacity slider** in the top-right that fades the whole window, and a
> **View → Background Color…** menu item that opens the system color palette.
> Along the way: the **preload script**, our first **IPC** messages, and the
> **native app menu**. These are the foundations M3 (open/save) builds on.

Branch: `feat/appearance`

---

## Step 0 — Design decisions, and testing the risky part first

### What we decided

| Question                         | Choice                                        | Why                                                                                                                             |
| -------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| What does opacity fade?          | The **whole window** (text too)               | Electron has this built in (`win.setOpacity`). Fading only the background needs a transparent window, which has platform quirks |
| Where is the color picker?       | **Native menu bar**: View → Background Color… | Settings live in menus in desktop apps; it doesn't take space in the editor                                                     |
| Remember settings after restart? | **Not yet**                                   | Keeps this feature small; saving to disk comes after M3 teaches file access                                                     |

`setOpacity` works on **macOS and Windows**. On Linux it does nothing. We
accept that (the slider still moves, it just has no effect).

### Prototype first: the color picker problem

Electron has **no built-in color dialog**. The plan:

1. The menu item lives in **main**. When clicked, it tells the **page**.
2. The page opens the browser's color picker with
   `<input type="color">.showPicker()`. On macOS, Chromium shows the
   **system color palette**.

**The risk:** browsers only allow `showPicker()` during **user
activation**, meaning right after the user clicks or presses a key **in the page**. This
stops websites from popping up pickers on their own. A menu click
happens **outside** the page, so would it count?

We tested three ways in a throwaway scratch app (not our project):

| Attempt                                                                                                                          | Result                                                      |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **A.** Main sends a normal IPC message → page calls `showPicker()`                                                               | ❌ `NotAllowedError: showPicker() requires user activation` |
| **B.** Main runs page code with `webContents.executeJavaScript(code, true)`                                                      | ✅ picker opened                                            |
| **C.** Same as B, but the code only **fires a named event**, `dispatchEvent(new Event('app:pick'))`, and the page listens for it | ✅ picker opened                                            |

The `true` in B and C is Electron's documented **`userGesture`** flag: "treat
this as if the user did it". **We'll use C:** main only _announces_
"open the background picker", and React decides what to do. Main never
reaches into the page's functions.

> **Bonus lesson from attempt A's first try:** the preload script couldn't
> see functions the page defined (`window.tryPick is not a function`). That's
> **`contextIsolation`**: preload and page run in **separate JavaScript
> worlds** for security. The only correct way across is **`contextBridge`**
> (Step 2).

**Habit:** when one part of a plan is uncertain, **prototype it in a scratch
folder before touching the real project.** Ten minutes of testing beats
building three steps and then finding the approach can't work.

---

## Step 1 — The opacity slider (UI only)

First the control itself. It moves and updates state, but doesn't fade the
window yet; that needs IPC (Step 2).

### `OpacitySlider.tsx`

```tsx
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
```

Same shape as `Editor` (Lesson 4): a **controlled** input with `value` +
`onChange` props, and the state lives in the parent.

| Attribute                     | Meaning                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `type="range"`                | HTML's built-in **slider**                                                                   |
| `min={0.3}`                   | Lowest value is 30%. **Not 0**: a fully invisible window is impossible to find and drag back |
| `max={1}`                     | 100% = fully solid                                                                           |
| `step={0.05}`                 | Moves in 5% steps                                                                            |
| `value={value}`               | Controlled: the slider shows our state                                                       |
| `aria-label="Window opacity"` | **Accessibility**: a slider has no visible text, so screen readers need this name            |
| `title={...}`                 | Tooltip on hover, e.g. "Opacity 75%"                                                         |

**`{0.3}` vs `"0.3"`:** in JSX, `{ }` passes a **number**; quotes pass a
**string**. Props that are numbers should get numbers.

**`` `Opacity ${Math.round(value * 100)}%` ``** is a **template literal**:
backticks plus `${ }` embeds values. Python: `f"Opacity {round(value * 100)}%"`.

**`Number(e.target.value)`**: an input's `.value` is **always a string**,
even for a slider: `'0.55'`, not `0.55`. Our prop type says `number`, so
we convert. Python: `float('0.55')`. (TypeScript enforces this: passing the
string straight through would fail type-checking.)

### `OpacitySlider.module.css`

```css
.slider {
  position: fixed;
  top: 8px;
  right: 12px;
  width: 120px;
}
```

| Property                | Meaning                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `position: fixed`       | Take it **out of the normal layout** and pin it to the **window**. It floats above the editor instead of pushing it down |
| `top: 8px; right: 12px` | Its distance from the window's top and right edges, so it sits in the top-right                                          |
| `width: 120px`          | A compact slider                                                                                                         |

Compare with Lesson 4: the editor and status bar are **in the flex layout**
(stacked). The slider is **on top of** it. `position: fixed` is the standard
way to make something float.

### `App.tsx`

```tsx
const [opacity, setOpacity] = useState(1)
// ...
<OpacitySlider value={opacity} onChange={setOpacity} />
```

A **second piece of state**. A component can have as many `useState` calls as
it needs, one per independent value. `1` = start fully solid.

Why in `App` and not inside the slider? In the next step the value must also
be **sent to main**. Keeping the state in `App` keeps all of the app's state in one
place, the same reason as Lesson 4's "lift state up".

### Run it

`npm run dev`: a slider in the top-right. Drag it and hover to see the
percentage. **The window doesn't fade yet**: the renderer can't touch the
window, only main can. That's the next step.

> **Known gap:** long first lines of text can run under the slider. We'll tidy
> spacing once the feature is complete.

---

## Step 2 — The preload bridge and our first IPC message

### Why the slider alone did nothing

The slider runs in the **renderer**: a sandboxed web page. Only **main** can
change the window (Lesson 1). So the page must **send a message** to main:

```
Slider (renderer)
   │ window.api.setOpacity(0.5)
   ▼
Preload script ── ipcRenderer.send('window:set-opacity', 0.5) ──►  Main
                                                                     │ validate
                                                                     ▼
                                                            win.setOpacity(0.5)
```

This is **IPC** (inter-process communication). In the web-app analogy from
Lesson 1, it's the **POST request** from the page to the "server".

### Piece 1: `src/shared/api.ts`, the contract

```ts
export type Api = {
  setOpacity: (opacity: number) => void
}
```

A **type only**, describing exactly what the page is allowed to call. It lives in
`src/shared/` because **both** sides use it: preload **implements** it, and the
renderer **calls** it. If they ever disagree, TypeScript fails.

It contains no runtime code and imports nothing, so it's safe to include in
both the Node and the browser configs.

### Piece 2: `src/preload/index.ts`, the bridge

```ts
import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/api'

const api: Api = {
  setOpacity: (opacity) => ipcRenderer.send('window:set-opacity', opacity),
}

contextBridge.exposeInMainWorld('api', api)
```

**What is a preload script?** A small script that runs **before** the page loads,
in a special position: it can use a few Electron APIs (like `ipcRenderer`),
but it runs in a **separate JavaScript world** from the page
(`contextIsolation`, the thing our prototype bumped into in Step 0).

| Line                                          | Meaning                                                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `import type { Api }`                         | `import type` = import **only a type**; nothing is included at runtime                                                                           |
| `const api: Api = {...}`                      | Our implementation; `: Api` makes TypeScript check it matches the contract                                                                       |
| `(opacity) => ...`                            | No type needed on `opacity`: TypeScript **infers** `number` from `Api`                                                                           |
| `ipcRenderer.send(channel, value)`            | Send a one-way message to main. `'window:set-opacity'` is the **channel** name, like a URL path. The `area:action` naming is a common convention |
| `contextBridge.exposeInMainWorld('api', api)` | The **only** correct way across the isolation wall: makes `api` available to the page as **`window.api`**                                        |

**Why not just give the page `ipcRenderer`?** Then any code running in the page,
including malicious content, could send **any** message on **any** channel.
Exposing **one specific function** is the principle of **least privilege**:
the page gets exactly what it needs, nothing more. This is Electron's official
security recommendation.

### Piece 3: `src/main/index.ts`, receive, validate, act

```ts
ipcMain.on('window:set-opacity', (event, opacity: unknown) => {
  if (typeof opacity !== 'number' || !Number.isFinite(opacity)) return
  BrowserWindow.fromWebContents(event.sender)?.setOpacity(Math.min(Math.max(opacity, 0.3), 1))
})
```

| Part                                                         | Meaning                                                                                                                                         |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `ipcMain.on(channel, handler)`                               | "When a message arrives on this channel, run this." Python: registering a route handler, like `@app.post('/window/set-opacity')`                |
| `event`                                                      | Info about the message, including **who sent it** (`event.sender`)                                                                              |
| `opacity: unknown`                                           | **Deliberately not `number`.** Data from the renderer could be **anything** (a bug, or an attacker). `unknown` forces us to check it before use |
| `typeof opacity !== 'number' \|\| !Number.isFinite(opacity)` | Reject non-numbers, and `NaN`/`Infinity` (which _are_ `typeof 'number'` in JS!). `return` = ignore the message                                  |
| `BrowserWindow.fromWebContents(event.sender)`                | Find **the window that sent the message**, so this works even with multiple windows later                                                       |
| `?.`                                                         | **Optional chaining**: if no window was found (`null`), skip the call instead of crashing                                                       |
| `Math.min(Math.max(opacity, 0.3), 1)`                        | **Clamp** into 0.3–1, so even a bad value can't make the window invisible                                                                       |

**Golden rule of IPC: main never trusts the renderer.** The slider has
`min={0.3}`, but a compromised page could send anything. **Validate in main**,
like a web server validates request bodies even though the form already did.

The `BrowserWindow` also gets the preload script:

```ts
webPreferences: { preload: join(__dirname, '../preload/index.js') },
```

That's the **built** file (`out/preload/index.js`), like the renderer path.

**Security settings:** we don't write `contextIsolation: true`,
`nodeIntegration: false` or `sandbox: true`, because those are **already the
defaults** in modern Electron. Writing them would add lines without changing
anything; CLAUDE.md forbids ever turning them off.

### Piece 4: `src/renderer/src/env.d.ts`, teaching TypeScript about `window.api`

```ts
import type { Api } from '../../shared/api'

declare global {
  interface Window {
    api: Api
  }
}
```

The browser's `Window` type has no `api`, so TypeScript would reject
`window.api`. This **extends** the built-in `Window` type: `declare global`
adds to the global types, and `interface Window` **merges** with the existing one.

`.d.ts` = a **declaration file**: only types, no code. (Python: like a `.pyi`
stub file.)

### Piece 5: `App.tsx`, send on change

```tsx
function changeOpacity(value: number) {
  setOpacity(value)
  window.api.setOpacity(value)
}
// ...
;<OpacitySlider value={opacity} onChange={changeOpacity} />
```

One function does both: update React state (the slider moves) **and** tell
main (the window fades). This is an **event handler**: code that runs
because the **user did something**. React's docs recommend doing this kind
of work directly in event handlers.

### Wiring

| File                      | Change                              | Why                                                                   |
| ------------------------- | ----------------------------------- | --------------------------------------------------------------------- |
| `electron.vite.config.ts` | `preload: {}`                       | Build `src/preload/index.ts` → `out/preload/index.js` (default entry) |
| `tsconfig.node.json`      | include `src/preload`, `src/shared` | Preload runs on the Electron/Node side                                |
| `tsconfig.web.json`       | include `src/shared`                | The renderer needs the `Api` type                                     |

### End-to-end test

We launched the built app with debugging ports open and had a script call
`window.api` **inside the page**, then asked **main** for the real window opacity:

```
page sees window.api: object / function
page sees Node require: undefined          ← sandbox: no Node in the page ✅
opacity before: 1
opacity after setOpacity(0.5): 0.5         ← IPC works ✅
after setOpacity(0.01) (clamped?): 0.3     ← clamping works ✅
after setOpacity("hack") (ignored?): 0.3   ← validation works ✅
```

### Try it

**Restart** `npm run dev` (we changed **main**, which doesn't hot-reload:
Lesson 2, §6.5). Drag the slider left and your wallpaper shows through the whole
window.

---

**Next step:** a native **app menu**, keeping the standard File/Edit/Window menus,
plus our own **View → Background Color…** item.
