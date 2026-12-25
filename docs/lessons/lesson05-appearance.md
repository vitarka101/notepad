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

## Step 3 — The native app menu

### `src/main/menu.ts`

```ts
import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { MenuEvent } from '../shared/menu-events'

function sendMenuEvent(window: unknown, name: string) {
  if (window instanceof BrowserWindow) {
    window.webContents.executeJavaScript(`dispatchEvent(new Event('${name}'))`, true)
  }
}

export function setAppMenu() {
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' } as const] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        {
          label: 'Background Color…',
          click: (_item, window) => sendMenuEvent(window, MenuEvent.PickBackground),
        },
        {
          label: 'Reset Background',
          click: (_item, window) => sendMenuEvent(window, MenuEvent.ResetBackground),
        },
        { type: 'separator' },
        { role: 'reload' },
        // ... zoom, dev tools, full screen
      ],
    },
    { role: 'windowMenu' },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
```

**Why its own file?** `index.ts` is for starting the app. The menu is a
separate concern that will grow (File → Open/Save in M3). One topic per file.

### A menu is just data: the **template**

The menu is described as an **array of objects**, one per top-level menu, and
`Menu.buildFromTemplate` turns it into a real menu. (Like React: describe
it and let the library build it.)

| Item shape                          | Meaning                                               |
| ----------------------------------- | ----------------------------------------------------- |
| `{ role: 'editMenu' }`              | A **role**: Electron builds the standard menu for you |
| `{ label: 'View', submenu: [...] }` | A custom top-level menu with items inside             |
| `{ label: '…', click: fn }`         | A custom item; `fn` runs when clicked                 |
| `{ type: 'separator' }`             | A divider line                                        |

### Roles: don't lose Copy and Paste

**`Menu.setApplicationMenu` replaces the entire default menu.** If we only
listed our View menu, **Cmd+C / Cmd+V / Cmd+Q would stop working**: those
shortcuts come from menu items. **Roles** rebuild the standard menus, with the
correct names, shortcuts and translations for each OS:

| Role                                  | Gives you                                      |
| ------------------------------------- | ---------------------------------------------- |
| `appMenu`                             | (macOS) About, Hide, **Quit**                  |
| `fileMenu`                            | Close Window (Quit on Windows/Linux)           |
| `editMenu`                            | **Undo, Redo, Cut, Copy, Paste, Select All**   |
| `reload`, `toggleDevTools`, `zoomIn`… | Individual standard items inside our View menu |
| `windowMenu`                          | Minimize, Zoom, window list                    |

Our test confirmed the Edit menu still has
`undo, redo, cut, copy, paste, pasteandmatchstyle, delete, selectall`.

**`process.platform === 'darwin'`**: `darwin` is macOS's internal name. Only
macOS has the app-name menu, so we add it **only there**:

```ts
...(isMac ? [{ role: 'appMenu' }] : [])
```

`...` is **spread**: insert the items of this array here. With `[]`, nothing
is inserted. Python: `[*(['x'] if is_mac else []), 'File', ...]`.

**`as const`** tells TypeScript that `'appMenu'` is that **exact** text, not just any
`string`, so it matches the `role` type. **`: MenuItemConstructorOptions[]`**
gives the whole template autocomplete and checking.

### Sending the menu click to the page

```ts
window.webContents.executeJavaScript(`dispatchEvent(new Event('${name}'))`, true)
```

This is approach **C** from Step 0's prototype:

- `executeJavaScript(code, true)` runs code in the page, and `true` =
  **`userGesture`**: treat it as a real user action, so `showPicker()` is
  allowed.
- The code only **fires a named event** (`menu:pick-background`). It doesn't
  call any page function. The page decides how to react.
- **Safe** because the code is a **fixed string from our own code**, never
  user input. (Running code built from user input would be a code-injection hole.)

**`window: unknown` + `instanceof BrowserWindow`**: Electron gives the click
handler the focused window, which could be missing (no window open) or a
non-browser window type. `instanceof` checks it's a real `BrowserWindow` before
we use `.webContents`. Python: `isinstance(window, BrowserWindow)`.

### `src/shared/menu-events.ts`

```ts
export const MenuEvent = {
  PickBackground: 'menu:pick-background',
  ResetBackground: 'menu:reset-background',
} as const
```

Main **sends** these names and the renderer **listens** for them. One shared
constant means a typo can't silently break the connection. Python analogy: an
`Enum`.

### `productName` in `package.json`

```json
"productName": "Notepad",
```

The app menu was titled **"notepad"** (from `"name"`, which must be lowercase
for npm). `productName` is the **human-facing** name Electron uses instead.
(In dev, macOS may still show "Electron" in bold in the menu bar, because it reads
that from the Electron program. The packaged app shows "Notepad".)

---

## Step 4 — Background color

### `BackgroundPicker.tsx`: a hidden color input that listens to the menu

```tsx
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
```

**`<input type="color" hidden>`**: HTML's built-in color input. On macOS,
Chromium opens the **system color palette** for it. `hidden` = not shown on
screen; we only need its picker, not its little color square.

#### Two new hooks

**`useRef`**: a way to **hold on to a real page element**.

```tsx
const input = useRef<HTMLInputElement>(null)
<input ref={input} ... />
// later: input.current is the actual <input> element
```

React normally handles the page for you, but some things need the **real element**:
calling `.showPicker()`, focusing, measuring. `ref={input}` tells React to put the
element into `input.current`. `<HTMLInputElement>` is a **type argument**
(a "generic"): "this ref holds an input element". Python:
`Optional[HTMLInputElement]`.

**`useEffect`**: run code **after** React renders, to sync with something
**outside React**.

Here, "outside React" means **window events** from main. We
**subscribe** when the component appears:

```tsx
useEffect(() => {
  window.addEventListener(...)     // subscribe
  return () => window.removeEventListener(...)   // the "cleanup": unsubscribe
}, [onChange])
```

| Part                 | Meaning                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| The function         | Runs after the component first appears on screen                                                           |
| `return () => {...}` | The **cleanup**: runs when the component disappears (or before the effect runs again)                      |
| `[onChange]`         | **Dependencies**: re-run the effect only if these change. `setBackground` never changes, so this runs once |

**Why the cleanup matters:** without it, every re-subscribe would add **another**
listener, so one menu click would fire several times. StrictMode (Lesson 4)
deliberately runs effects **twice** in dev to expose missing cleanups.
Python analogy: a context manager's `__enter__` / `__exit__`.

**`?.showPicker()`**: `input.current` is `null` until the element exists.
Optional chaining skips the call instead of crashing.

#### Event handler vs effect (when to use which)

| Situation                                     | Use           | Our example                                               |
| --------------------------------------------- | ------------- | --------------------------------------------------------- |
| The **user** did something in our UI          | Event handler | Slider → `changeOpacity` (Step 2)                         |
| Keep in sync with something **outside** React | `useEffect`   | Listening to menu events; setting `document.body`'s color |

### `App.tsx`: state for the color, applied to the page

```tsx
const [background, setBackground] = useState<string | null>(null)

useEffect(() => {
  document.body.style.backgroundColor = background ?? ''
  document.body.style.color = background ? textColorFor(background) : ''
}, [background])
// ...
<BackgroundPicker value={background} onChange={setBackground} />
```

**`useState<string | null>(null)`**: the type is "a color, **or** `null` =
no custom color (use the theme default)". With just `useState(null)`,
TypeScript would think it could **only ever** be `null`, so we say the type
explicitly.

**The effect:** `<body>` is **outside** what React draws (React only owns
`<div id="root">`), so we sync it in an effect that runs **whenever `background`
changes**.

- **`??`** is the **nullish coalescing** operator: "if the left side is `null`/`undefined`, use the
  right side". Setting a style to `''` **removes** it, which brings back the
  light/dark default. Python: `background if background is not None else ''`.
- **`a ? b : c`** is the **ternary** operator. Python: `b if a else c`.

### `color.ts`: readable text on any background

```ts
// Black or white, whichever is readable on the given #rrggbb background.
export function textColorFor(background: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#000000' : '#ffffff'
}
```

**The problem:** pick navy blue in light mode and the text stays black, so it's unreadable.

| Part                          | Meaning                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `#1e3a8a`                     | Hex color: red `1e`, green `3a`, blue `8a`, each 00–ff (0–255)                                                  |
| `.slice(i, i + 2)`            | Cut out 2 characters (Python: `s[i:i+2]`)                                                                       |
| `parseInt(…, 16)`             | Read as **base 16** (hex). Python: `int('1e', 16)` → 30                                                         |
| `[1, 3, 5].map(...)`          | Do it at positions 1, 3, 5 → `[r, g, b]`. Python: a list comprehension                                          |
| `0.299*r + 0.587*g + 0.114*b` | **Perceived brightness**: human eyes are most sensitive to green and least to blue (the classic "luma" weights) |
| `> 150 ? black : white`       | Bright background → black text, dark → white                                                                    |

Results we tested:

| Background       | Text  |
| ---------------- | ----- |
| `#ffffff` white  | black |
| `#ffeb3b` yellow | black |
| `#1e3a8a` navy   | white |
| `#000000` black  | white |

It's a **pure function** (same input, same output, no side effects), in its own file,
which makes it trivial to unit-test in M5.

### `Editor.module.css`: let the color show through

```css
background: transparent;
color: inherit;
```

A `<textarea>` has its **own** background and text color (form controls don't
inherit by default), which would **cover** the body color. `transparent` lets the
body show through; `inherit` takes the body's text color (from `textColorFor`).

### End-to-end test

We clicked the **real menu items** from main and checked the page:

```
menus: Notepad | File | Edit | View | Window
View menu: Background Color… | Reset Background | Reload | Toggle Developer Tools | Actual Size | Zoom In | Zoom Out | Toggle Full Screen
picker after menu click: opened                        ← user-gesture trick works ✅
after choosing #1e3a8a: body rgb(30, 58, 138), text rgb(255, 255, 255),
                        editorBg rgba(0, 0, 0, 0) (transparent), editorText white ✅
after Reset: body (default), text (default) ✅
Edit menu roles intact: undo,redo,cut,copy,paste,… ✅
```

### Try it

**Restart** `npm run dev` (main changed). Then **View → Background Color…**: the
macOS color palette opens, and the background follows as you drag. Try a dark
color: the text turns white. **View → Reset Background** goes back to the default.

Combine it with the opacity slider for a tinted, see-through note.

---

## Step 5 — Float on Top (always on top)

**The goal:** the note stays visible **above every other app**. Clicking into
VS Code or Chrome shouldn't hide it behind them. Combined with opacity, you can
read through it to the app underneath.

Electron calls this **always on top**. It's a **window** setting, so it lives
entirely in **main**, with no IPC or React needed.

### `menu.ts`: a checkbox menu item

```ts
export const floatOnTopByDefault = true
// ...
{
  label: 'Float on Top',
  type: 'checkbox',
  checked: floatOnTopByDefault,
  accelerator: 'CmdOrCtrl+Shift+T',
  click: (item, window) => window?.setAlwaysOnTop(item.checked),
},
{ type: 'separator' },
```

| Part                                   | Meaning                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `type: 'checkbox'`                     | A menu item with a ✓ that **toggles** each time it's clicked                                                                          |
| `checked: floatOnTopByDefault`         | Starts ticked                                                                                                                         |
| `accelerator: 'CmdOrCtrl+Shift+T'`     | Keyboard shortcut: **Cmd** on macOS, **Ctrl** on Windows/Linux, one string for all platforms. It's shown next to the item in the menu |
| `click: (item, window) => ...`         | Electron flips `item.checked` **before** calling us, so `item.checked` is the **new** state                                           |
| `window?.setAlwaysOnTop(item.checked)` | Apply it to the focused window. `?.` skips it if no window is focused                                                                 |

No `instanceof BrowserWindow` check this time: `setAlwaysOnTop` exists on
every window type, while `.webContents` (used by `sendMenuEvent`) only exists
on browser windows.

### `index.ts`: start in the same state

```ts
alwaysOnTop: floatOnTopByDefault,
```

The checkbox and the window must **agree at launch**. If the window started
normal while the menu showed ✓, the first click would "turn off" something that
wasn't on. **One shared constant** keeps them in sync: change it in one place.

**Why on by default?** Floating is the point of this note-style app, and since
settings aren't saved yet, you'd otherwise have to re-enable it on every launch.
When we add saved settings, the remembered choice will replace this default.

### Test

```
at launch     → window on top: true,  checkbox: true,  shortcut: CmdOrCtrl+Shift+T
after click 1 → window on top: false, checkbox: false
after click 2 → window on top: true,  checkbox: true
```

### Try it

Restart `npm run dev`, then click into another app: the note stays in front.
Drag the opacity slider down to see that app through it. **Cmd+Shift+T** (or
View → Float on Top) toggles it. (The shortcut works while Notepad is the active
app.)

> **Limitation: full-screen apps.** On macOS, a full-screen app (green
> button) gets its own **Space** (a separate desktop), and a normal
> always-on-top window doesn't follow it there. Step 6 solves this.

> **Later change:** Step 6 replaces `floatOnTopByDefault` with a `settings`
> object that holds all the window settings.

---

## Step 6 — Floating over full-screen apps (macOS)

### The problem, and what we found by testing

Make Chrome or VS Code full screen and the note disappears, because it's on a
different Space. Electron's API for this is:

```ts
window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
```

We prototyped it in a scratch app first (the Step 0 habit) and checked the Dock:

| Setting                                             | Dock icon              | Floats over full-screen apps?                                                  |
| --------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------ |
| Normal                                              | ✅                     | ❌                                                                             |
| `visibleOnFullScreen: true`                         | ❌ **hidden** while on | ✅                                                                             |
| `+ skipTransformProcessType: true` (keeps the Dock) | ✅                     | ⚠️ Probably not: Electron's source notes that macOS 10.14+ stopped allowing it |

**Why the Dock icon disappears:** since macOS 10.14, only **background helper
apps** (macOS calls them "UI element" or "accessory" apps) may float over other apps'
full-screen spaces. Electron temporarily turns our app into one. Helper apps
have **no Dock icon and no menu bar**, so **our View menu disappears** while
this mode is on.

That's a real **trade-off**, so the user chose the design:

1. **"Show Over Full-Screen Apps" is a toggle, off by default.** The app starts
   as a normal Mac app; turn this on when needed, and turning it off restores
   the Dock icon and menu bar.
2. **A right-click menu inside the note** with the same items, so settings
   stay reachable when the menu bar is gone. (It also gives the text area
   Cut/Copy/Paste on right-click, which Electron doesn't provide by itself.)

### One list of items, two menus

The View items now appear in **two** places: the menu bar and the right-click
menu. Writing them twice would let them drift apart (the **stale copy** problem
from Lesson 4, in a new place). So **one function builds the list**, and both menus
use it:

```ts
function viewItems(): MenuItemConstructorOptions[] {
  return [
    { label: 'Float on Top', type: 'checkbox', checked: settings.floatOnTop, ... },
    ...(isMac ? [{ label: 'Show Over Full-Screen Apps', ..., enabled: settings.floatOnTop }] : []),
    { type: 'separator' },
    { label: 'Background Color…', ... },
    { label: 'Reset Background', ... },
  ]
}

// Menu bar:      submenu: [...viewItems(), ...reload, zoom, etc.]
// Right-click:   [cut, copy, paste, selectAll, separator, ...viewItems()]
```

### One place for the settings

```ts
export const settings = { floatOnTop: true, overFullScreen: false }
```

This replaces `floatOnTopByDefault`. It's the **single source of truth** for
the window settings in main (Lesson 4's idea, now in the main process). The
check marks are built **from** it (`checked: settings.floatOnTop`), and
`index.ts` reads it for the starting state: `alwaysOnTop: settings.floatOnTop`.

**Keeping check marks right:** each menu is built from `settings` at the moment
it's created. So after every change we call `setAppMenu()` to **rebuild** the menu
bar. The right-click menu is built **fresh on every right-click**, so it's always current.
Rebuilding a menu takes microseconds, which is the standard approach.

### The two toggles

```ts
function setFloatOnTop(window: BrowserWindow, on: boolean) {
  settings.floatOnTop = on
  window.setAlwaysOnTop(on)
  if (!on && settings.overFullScreen) setOverFullScreen(window, false)
  else setAppMenu()
}

// macOS only lets a window float over other apps' full-screen spaces if the app hides its
// Dock icon and menu bar while this is on. The right-click menu keeps the settings reachable.
function setOverFullScreen(window: BrowserWindow, on: boolean) {
  settings.overFullScreen = on
  window.setAlwaysOnTop(settings.floatOnTop, on ? 'screen-saver' : 'floating')
  window.setVisibleOnAllWorkspaces(on, { visibleOnFullScreen: on })
  setAppMenu()
}
```

| Rule                                                  | Why                                                                                                                                                                               |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Over full-screen" needs "Float on Top"               | Floating over full-screen apps only makes sense when floating. The item is **disabled** (`enabled: settings.floatOnTop`) when Float is off                                        |
| Turning Float **off** also turns full-screen mode off | Otherwise the app would stay a Dock-less helper app for no reason                                                                                                                 |
| Window **level** `'screen-saver'` while on            | Windows are layered by level. `'floating'` (the default for always-on-top) is above normal windows; full-screen apps often need a higher level. Only raised while this mode is on |
| `setVisibleOnAllWorkspaces(on, …)`                    | `visibleOnAllWorkspaces` = follow you to **every** Space; `visibleOnFullScreen` = including full-screen ones                                                                      |
| Only on macOS (`isMac ? [...] : []`)                  | `visibleOnFullScreen` is a macOS concept; the item doesn't appear elsewhere                                                                                                       |

**The comment above `setOverFullScreen`** explains _why_ the code is shaped this way.
This is the kind of comment worth writing: a future contributor would
otherwise be confused by the Dock icon vanishing, or "fix" it by removing the
right-click menu.

**`onWindow(action)`**: all click handlers need "if the window is a real
`BrowserWindow`, do this". `onWindow` wraps that check once and returns a click
handler: a function that **returns a function**. Python: like a decorator.

**`!settings.floatOnTop`** instead of `item.checked`: we flip **our** state, because
that's the source of truth, not the menu item's.

### The right-click menu

```ts
export function showContextMenu(window: BrowserWindow) {
  Menu.buildFromTemplate([
    { role: 'cut' },
    { role: 'copy' },
    { role: 'paste' },
    { role: 'selectAll' },
    { type: 'separator' },
    ...viewItems(),
  ]).popup({ window })
}
```

```ts
// index.ts
win.webContents.on('context-menu', () => showContextMenu(win))
```

`'context-menu'` is the page's **right-click** event (or Ctrl+click on a Mac
trackpad). Main listens to it **directly** on the window's `webContents`, with no IPC
or preload needed. `.popup({ window })` shows the menu at the mouse position.

### Test

```
right-click handler registered: 1
1 launch               → onTop=true  allSpaces=false dock=true  | ✓float ✓overFS=false
2 over full-screen ON  → onTop=true  allSpaces=true  dock=false | ✓float ✓overFS=true
3 over full-screen OFF → onTop=true  allSpaces=false dock=true  | ✓float ✓overFS=false
4 ON, then float OFF   → onTop=false allSpaces=false dock=true  | overFS off + disabled
5 float ON again       → onTop=true  allSpaces=false dock=true  | overFS enabled again
```

**Not tested automatically:** floating over a _real_ full-screen app, which
needs a full-screen app on screen, so it has to be checked **by hand** (below).

### Try it

1. Restart `npm run dev`.
2. Right-click in the note → **Show Over Full-Screen Apps**. The Dock icon and
   menu bar disappear (expected).
3. Make Chrome or VS Code full screen (green button): the note floats on top.
4. Right-click in the note → untick it to get the Dock icon and menu bar back.

### Later bug fix: the color picker was hidden in this mode

_Found during Lesson 7._ With **Show Over Full-Screen Apps** on, **Background
Color…** seemed to do nothing.

**Diagnosis (measure first, then fix).** macOS stacks windows in numbered
**levels**: higher numbers are drawn on top. We asked macOS for our app's
windows and their levels:

```
mode ON, after Background Color…
window layer=1000 size=800x600   ← the note ('screen-saver' level)
window layer=101  size=234x252   ← the color picker panel: open, but BELOW the note
```

The picker **did** open; it was hidden behind the note, because in this mode we
raise the note to `'screen-saver'` (1000), above almost everything, including
the picker.

**Fix:** lower the note while picking, and raise it again when picking is done.

```ts
// src/main/menu.ts
// The color panel opens below the "screen-saver" level, so it would be hidden behind the note.
// Lower the note while picking; the page tells us when picking is done, and we raise it again.
function pickBackground(window: BrowserWindow) {
  if (settings.overFullScreen) window.setAlwaysOnTop(true, 'floating')
  sendMenuEvent(window, MenuEvent.PickBackground)
}

ipcMain.on('window:picker-closed', (event) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (window && settings.overFullScreen) window.setAlwaysOnTop(settings.floatOnTop, 'screen-saver')
})
```

**How do we know picking is done?** The first idea was "when the note gets
focus back", but testing showed Electron **doesn't** report the note losing
focus while the color panel is open, so that signal never came. Instead the
**page** reports it, because it can see the clearer signals:

```ts
// src/renderer/src/BackgroundPicker.tsx
const pick = () => {
  input.current?.showPicker()
  // Picking is done when a color is chosen (change) or you click/type in the note again.
  const done = new AbortController()
  const finish = () => {
    done.abort()
    window.api?.pickerClosed()
  }
  input.current?.addEventListener('change', finish, { signal: done.signal })
  document.addEventListener('pointerdown', finish, { signal: done.signal })
  document.addEventListener('keydown', finish, { signal: done.signal })
}
```

| Code                                        | Meaning                                                                                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `'change'` on the color input               | Fires when you've **chosen** a color and closed the panel (`'input'` fires while dragging)                                            |
| `'pointerdown'` / `'keydown'` on `document` | You clicked or typed in the note: you're back                                                                                         |
| `new AbortController()` + `{ signal }`      | One switch that removes **all three** listeners at once: `done.abort()`. Whichever event happens first wins; the others are cancelled |
| `window.api?.pickerClosed()`                | New preload function → IPC `'window:picker-closed'` → main raises the note                                                            |

`pickerClosed` was added to `src/shared/api.ts` and `src/preload/index.ts` the
same way as `setOpacity`.

**Result** (note's level through the flow, mode on):

```
mode ON                         → layer 1000
Background Color… (picker open) → layer 3      ← below the picker (101): visible
click back in the note          → layer 1000
pick again                      → layer 3
color chosen + panel closed     → layer 1000
```

> **Lesson:** "it does nothing" often means "it happened where you can't see
> it". Measuring (here: asking macOS for window levels) found the real cause in
> one step, instead of guessing.

---

**Next step:** wrap up Lesson 5: fix the slider overlapping long first lines,
update `CLAUDE.md`, commit and open the PR.
