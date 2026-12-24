# Lesson 4 — React: the editor UI (M2)

> Goal: replace our static "Hello" page with a real React UI: a text editor
> and a status bar that counts lines and characters.

Branch: `feat/editor-ui` (started from the latest `main`, Lesson 3 rule)

---

## Step 0 — What React is, and why we use it

### The problem React solves

Our notepad needs a text box, and a status bar showing **"3 lines · 42
characters"** that updates as you type.

**Without React** ("vanilla" JavaScript), you tell the page **step by step
what to change**. This is called **imperative** code:

```js
const editor = document.querySelector('textarea')
const status = document.querySelector('#status')

editor.addEventListener('input', () => {
  const text = editor.value
  status.textContent = `${text.split('\n').length} lines · ${text.length} characters`
})
```

That's fine for one feature. But a real notepad grows: a window title with a
`*` for unsaved changes, tabs, a word count, a "modified" dot, dark mode. **Every
time the text changes, you must remember to update every place that depends
on it.** Forget one and the UI shows stale information. That's a whole class
of bugs, and the code turns into a web of "when X changes, also update Y and Z".

**With React**, you describe **what the UI should look like** for the
current data, and React works out what to change. This is called
**declarative** code:

```tsx
function App() {
  const [text, setText] = useState('')

  return (
    <>
      <textarea value={text} onChange={(e) => setText(e.target.value)} />
      <div>
        {text.split('\n').length} lines · {text.length} characters
      </div>
    </>
  )
}
```

You never write "update the status bar". When `text` changes, React
**re-runs** `App`, gets the new description, and updates **only** the parts of
the page that actually differ.

> **The core idea: `UI = f(state)`.** The screen is a function of your data.
> Change the data and the screen follows automatically.

**Python comparison:** if you've used **Streamlit**, it's the same mental model.
Streamlit re-runs your script top to bottom on every interaction, and you just
write what the page should show. React re-runs your **component functions**
when their data changes.

### The four building blocks

| Concept       | What it is                                                                                                | Python analogy                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Component** | A function that returns UI (`function StatusBar() {...}`). Apps are trees of small components             | A function returning an HTML template                                  |
| **JSX**       | HTML-like syntax inside TS (`<div>{count}</div>`); `{ }` embeds any expression                            | An f-string for HTML: `f"<div>{count}</div>"`                          |
| **Props**     | Inputs passed **into** a component: `<StatusBar text={text} />`                                           | Function arguments                                                     |
| **State**     | Data a component **remembers** between re-runs, created with `useState`. Changing it triggers a re-render | An instance attribute on an object that redraws itself when it changes |

Our notepad as a **component tree** (what we'll build):

```
App            ← owns the state: text
├── Editor     ← gets text + a "text changed" callback as props
└── StatusBar  ← gets text as a prop, displays the counts
```

Data flows **down** (parent → child via props) and changes flow **up** (child calls
a callback the parent gave it). This **one-way data flow** makes bugs easy to
trace: to see why the status bar is wrong, look at what its parent passed it.

### How React updates the page efficiently (simplified)

1. Your component returns a **description** of the UI: lightweight objects,
   not real page elements. (This is often called the **virtual DOM**.)
2. When state changes, React gets a **new** description.
3. It **compares** the new description with the old one (**reconciliation**).
4. It applies **only the differences** to the real page.

So re-running `App` on every keystroke is cheap: if only the status text
changed, only that one piece of text on the page is touched. The textarea, and
your cursor position in it, are left alone.

### Why React is the industry standard

- **Most used, by far.** React is the most widely used UI library in
  developer surveys year after year (e.g. the Stack Overflow Developer Survey).
  It was released by Facebook (Meta) in 2013 and is still maintained by Meta.
- **Used by big products:** Facebook, Instagram, WhatsApp Web, Netflix, Airbnb,
  Discord, Notion, the Slack desktop app (Electron + React, like us).
- **Largest ecosystem:** almost any UI need (editors, drag and drop, charts,
  forms, testing) already has a React library. That matters later for features
  like a code-style editor or Markdown preview.
- **Jobs and contributors:** it's the most requested front-end skill, so an
  open-source project in React has the **most potential contributors**.
- **Learn once, use everywhere:** the same concepts work for websites (Next.js),
  desktop (Electron), and mobile (React Native).
- **Mature and stable:** a decade of production use, good docs
  ([react.dev](https://react.dev)), and careful upgrade paths.

### Honest downsides

| Downside                                    | What it means for us                                                        |
| ------------------------------------------- | --------------------------------------------------------------------------- |
| Only a **UI library**, not a full framework | You choose extras yourself (routing, state management). A notepad needs few |
| Re-rendering can be wasteful in huge apps   | Needs care at scale; irrelevant for a notepad                               |
| JSX and "hooks" have a learning curve       | That's what this lesson is for                                              |
| Larger download than Svelte/Solid           | Doesn't matter in a desktop app (no download per visit)                     |

### Do we even need React for a notepad?

Honestly, a **tiny** notepad (a text box and Save) could be plain JavaScript.
We use React because:

1. **The roadmap grows**: unsaved-changes tracking, menus, settings, tabs,
   find and replace, Markdown preview. All of that is state that many parts of
   the UI depend on, which is exactly the problem React solves.
2. **You're learning the industry standard**, so the skills carry over to
   other jobs and projects.

### Alternatives (recap from Lesson 1)

| Library        | Key difference                                                                 |
| -------------- | ------------------------------------------------------------------------------ |
| **Vue**        | Templates closer to plain HTML; gentle learning curve                          |
| **Svelte**     | A compiler: less code, no virtual DOM                                          |
| **Solid**      | React-like JSX, but updates exactly what changed (no re-running components)    |
| **Angular**    | A full framework (routing, forms, HTTP built in); popular in large enterprises |
| **Vanilla JS** | No library; fine for small pages, gets messy as state grows                    |

---

## Step 1 — Installing React

### Two commands, two kinds of dependency

```bash
npm install react react-dom
npm install --save-dev @vitejs/plugin-react @types/react @types/react-dom
```

| Package                            | Kind           | Role                                                               |
| ---------------------------------- | -------------- | ------------------------------------------------------------------ |
| `react`                            | **dependency** | The core: components, state, and re-rendering                      |
| `react-dom`                        | **dependency** | Puts React's output into a **web page** (the DOM)                  |
| `@vitejs/plugin-react`             | dev            | Teaches Vite to compile JSX, and adds Fast Refresh (HMR for React) |
| `@types/react`, `@types/react-dom` | dev            | Type definitions, like `@types/node` (Lesson 2, Step 7)            |

This is our **first real `dependencies` entry**:

```json
"dependencies": {
  "react": "^19.3.1",
  "react-dom": "^19.3.1"
},
```

Recall the rule from Lesson 2: **`dependencies` = needed while the app
runs**. React's code ships inside the app, because every time you type, React is
running. The plugin and types are only needed while **building**, so they're
dev dependencies.

### Why two packages, `react` and `react-dom`?

React itself doesn't know about web pages. It only works out "what should the
UI look like?" A separate **renderer** package draws that output somewhere:

| Package        | Draws to             | Used for               |
| -------------- | -------------------- | ---------------------- |
| `react-dom`    | A web page (the DOM) | Websites, **Electron** |
| `react-native` | Native phone UI      | iOS and Android apps   |

Splitting it this way lets the same React concepts work on many platforms.

> **"DOM"** (Document Object Model) = the browser's live, in-memory tree of the
> page's elements (`<html>` → `<body>` → `<h1>`…). Changing the DOM changes
> what's on screen.

### Checking peer dependencies (Lesson 3 habit)

```bash
npm view @vitejs/plugin-react peerDependencies
# vite: '^8.0.0', plus three others
npm view @vitejs/plugin-react peerDependenciesMeta
# the other three: { optional: true }
```

The plugin needs Vite 8 (we have it). The three extra peer dependencies are
marked **optional**: they're only needed for advanced features like the
React Compiler. Always check `peerDependenciesMeta` before installing extras
you don't need.

### `electron.vite.config.ts`

```ts
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {},
  renderer: { plugins: [react()] },
})
```

| Change                                     | Meaning                                                                                                           |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `import react from '@vitejs/plugin-react'` | Load the plugin                                                                                                   |
| `renderer: { plugins: [react()] }`         | Use it **only for the renderer**. `react()` creates the plugin; `plugins` is a list because you can stack several |

**Why only the renderer?** React runs in the **page**. The main process
(Node) has no UI, so it doesn't need JSX. This keeps each process's build
doing only what it needs.

**What a Vite plugin is:** a piece of code that hooks into the build to handle
something extra. Here, the plugin turns JSX like `<h1>Hi</h1>` into JavaScript
function calls the browser can run, and adds **Fast Refresh** (the "keeps
state" HMR from Lesson 2, §6.5).

---

## Step 2 — React on screen for the first time

> **Order change:** we planned to split `tsconfig.json` first, but a quick
> test showed TypeScript **errors when a config has no files to check**
> (`TS18003: No inputs were found`), and the renderer had no `.tsx` files yet.
> So we write the first React file first, and split the config next.
> (Testing an assumption in a scratch folder before changing the real
> project is a good habit.)

### `src/renderer/index.html`: a place for React to draw

```html
<body>
  <div id="root"></div>
  <script type="module" src="./src/main.tsx"></script>
</body>
```

| Line                                          | Meaning                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `<div id="root"></div>`                       | An **empty box**. React will fill it with our whole UI. `id="root"` is the name we use to find it |
| `<script type="module" src="./src/main.tsx">` | Load and run our code. `type="module"` allows `import`. Vite compiles the `.tsx` to JS on the fly |

The page stays almost empty. **React builds everything else from code**, so
this HTML file rarely changes again. This is called a **single-page app**.

**Folder convention:** electron-vite expects renderer code in
`src/renderer/src/`, next to `index.html` in `src/renderer/`. HTML is the entry
point; `src/` holds the code.

### `src/renderer/src/main.tsx`: starting React

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <h1>Hello from React</h1>
  </StrictMode>,
)
```

**`.tsx`** = TypeScript + JSX. Files containing JSX must use this extension.

**Line 1: `import { StrictMode } from 'react'`**: a helper component from React
(below).

**Line 2: `import { createRoot } from 'react-dom/client'`**: from `react-dom`, the
package that draws to web pages (Step 1). `/client` = the browser version.

**Line 4: `createRoot(document.getElementById('root')!)`**, read inside out:

- `document`: the browser's object for the whole page. It only exists in the
  **renderer**; main has no page. (Next step makes TypeScript enforce that.)
- `.getElementById('root')`: find the element with `id="root"`, our empty
  `<div>`. Python analogy: `soup.find(id='root')` in BeautifulSoup.
- **`!`** (the **non-null assertion**): `getElementById` returns _"an element,
  or `null` if none exists"_, so its type is `HTMLElement | null`. Strict
  mode won't let us pass a maybe-`null`. The `!` tells TypeScript _"trust me,
  it exists"_. That's safe here because we wrote the `<div>` ourselves. Use `!`
  rarely: if you're wrong, it crashes at runtime.
- `createRoot(...)`: make that `<div>` the **root**, where React draws.

**`.render(...)`**: draw this UI into the root. From here on, React owns
everything inside `<div id="root">`.

**Lines 5–7: the JSX**

```tsx
<StrictMode>
  <h1>Hello from React</h1>
</StrictMode>
```

It looks like HTML, but it's **TypeScript**. The React plugin converts it into
function calls (roughly `jsx('h1', { children: 'Hello from React' })`).

**`<StrictMode>`** is a **development-only checker** wrapped around the app. It
renders nothing visible, but warns about common mistakes, for example by running
some code **twice** in dev to expose bugs that only happen on re-runs. In a
production build it does nothing. Every official React template includes it.

**The trailing comma after `</StrictMode>,`** was added by Prettier (its
default `trailingComma: "all"`). Trailing commas mean that adding another item
later changes one line in the diff instead of two.

### Run it

```bash
npm run dev
```

The window now shows **"Hello from React"**. This text came from JavaScript,
not HTML.

We checked the page's console (`ELECTRON_ENABLE_LOGGING=1 npm run dev` prints
it to the terminal) and saw:

```
[vite] connecting...
Download the React DevTools for a better development experience
[vite] connected.
```

The React DevTools message only appears once React is running, and there are
**no Content-Security-Policy errors**, so our `default-src 'self'` policy
still works with React.

> **Your editor may underline the JSX** right now ("Cannot use JSX unless the
> '--jsx' flag is provided"). That's because `tsconfig.json` doesn't include the
> renderer yet. It's fixed in the next step.

---

## Step 3 — Two TypeScript configs: Node vs browser

### Why split?

Our code now runs in **two different environments** (Lesson 1, §5):

|                             | Main process | Renderer                         |
| --------------------------- | ------------ | -------------------------------- |
| Runs in                     | Node.js      | Chromium (a web page), sandboxed |
| Has `document`, `window`    | ❌           | ✅                               |
| Has `fs`, `path`, `process` | ✅           | ❌                               |
| Uses JSX                    | ❌           | ✅                               |

With **one** config, TypeScript would allow both everywhere: you could write
`document.title` in main, or import `fs` in the renderer, and it would pass type
checking but **crash at runtime**. Two configs make TypeScript enforce the
real boundary.

### The three files

```
tsconfig.json        ← "solution" file: just points to the two below
tsconfig.node.json   ← main process + build config (Node)
tsconfig.web.json    ← renderer (browser + React)
```

This is the **electron-vite standard** layout (Vite's React template uses
the same pattern, with `tsconfig.app.json` + `tsconfig.node.json`).

#### `tsconfig.json`

```json
{
  "files": [],
  "references": [{ "path": "./tsconfig.node.json" }, { "path": "./tsconfig.web.json" }]
}
```

| Option         | Meaning                                                           |
| -------------- | ----------------------------------------------------------------- |
| `"files": []`  | This file checks **nothing itself**…                              |
| `"references"` | …it only lists the real configs. These are **project references** |

Your **editor** also reads this file, and then uses the right sub-config for each file
you open. So `main.tsx` gets JSX support, and `index.ts` gets Node types.

#### `tsconfig.node.json` (main)

Same as our old `tsconfig.json`, plus two lines:

```json
"composite": true,
"lib": ["esnext"],
```

#### `tsconfig.web.json` (renderer)

```json
{
  "compilerOptions": {
    "composite": true,
    "target": "esnext",
    "module": "esnext",
    "moduleResolution": "bundler",
    "lib": ["esnext", "dom"],
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true
  },
  "include": ["src/renderer/src"]
}
```

### The options that differ (the whole point)

| Option    | `node`             | `web`               | Meaning                                                                                                                           |
| --------- | ------------------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `lib`     | `["esnext"]`       | `["esnext", "dom"]` | **Built-in** APIs TypeScript knows. `esnext` = the JS language (`Array`, `Promise`…). `dom` = browser APIs (`document`, `window`) |
| `types`   | `["node"]`         | _(none)_            | Which `@types` packages to load. Only main gets Node's                                                                            |
| `jsx`     | _(none)_           | `"react-jsx"`       | Allow JSX, compiled the modern React way                                                                                          |
| `include` | `src/main`, config | `src/renderer/src`  | Which files belong to which environment                                                                                           |

**Important detail:** if you leave `lib` out, TypeScript **includes `dom`
by default**. That's why the node config must say `["esnext"]` explicitly: it
**removes** browser APIs from main.

**`composite: true`** is required for a config that's used as a reference. It lets
TypeScript treat each one as a separate project and **cache** results (see
`.tsbuildinfo` below).

The other options are the same in both, for the same reasons as in Lesson 2,
Step 7. (Some projects move shared options into a `tsconfig.base.json` and use
`"extends"`. With only two short files, repeating them is clearer.)

### `typecheck` now uses `--build`

```json
"typecheck": "tsc --build"
```

`tsc --build` (short: `-b`) reads `tsconfig.json`, follows its `references`,
and checks **each project with its own settings**.

### `*.tsbuildinfo` → `.gitignore`

`--build` writes small cache files (`tsconfig.node.tsbuildinfo`,
`tsconfig.web.tsbuildinfo`) recording what was already checked, so the next run
only rechecks changed files. Caches are generated, so they go in `.gitignore`:

```gitignore
*.tsbuildinfo
```

`*` = any name. Python equivalent: ignoring `__pycache__/`.

### Proof that it works

We added two deliberately wrong files:

```ts
// src/main/_demo.ts: browser API in main
document.title = 'x'
```

```ts
// src/renderer/src/_demo.ts: Node API in the renderer
import { readFileSync } from 'node:fs'
```

```
src/main/_demo.ts(1,1): error TS2584: Cannot find name 'document'.
  Do you need to change your target library? Try changing the 'lib' compiler option to include 'dom'.
src/renderer/src/_demo.ts(1,30): error TS2591: Cannot find name 'node:fs'.
  Do you need to install type definitions for node? ...
```

Both mistakes are caught before the app ever runs. The second one also
matches our **security model**: the renderer is sandboxed and can't touch the
file system. It must ask main through the preload bridge (M3).

---

## Step 4 — Our first component: `App`

### `src/renderer/src/App.tsx`

```tsx
export function App() {
  return <h1>Notepad</h1>
}
```

That's a complete React component. **A component is just a function that
returns JSX.** No class, no registration, no special syntax.

| Part                      | Meaning                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `function App()`          | A normal TypeScript function                                                                                 |
| `return <h1>Notepad</h1>` | It returns a **description** of UI (Step 0: "virtual DOM")                                                   |
| `export`                  | Other files may import it. Python: names in a module are importable by default; in JS you must `export` them |

TypeScript **infers** the return type, so we don't write it. Adding
`: JSX.Element` would be noise.

### The three rules that make it a component

1. **The name starts with a capital letter.** In JSX, lowercase means a built-in HTML
   tag (`<h1>`, `<div>`) and Capitalized means **your** component (`<App />`).
   Our demo proved it:

   ```tsx
   function app() {
     return <h1>x</h1>
   }
   const el = <app />
   // error TS2339: Property 'app' does not exist on type 'JSX.IntrinsicElements'.
   ```

   TypeScript looked for an HTML tag called `<app>`, which doesn't exist.

2. **It returns JSX** (or `null` to render nothing).

3. **It's used like a tag:** `<App />`, not `App()`. React calls the function
   for you, at the right times (whenever its data changes).

### `main.tsx` changes

```tsx
import { App } from './App'
// ...
;<StrictMode>
  <App />
</StrictMode>
```

| Line                          | Meaning                                                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `import { App } from './App'` | `./` = "a file next to this one". **No `.tsx` extension**: Vite (and `moduleResolution: "bundler"`) finds it                       |
| `<App />`                     | Render our component. `/>` = **self-closing**, since there's nothing between the tags. `<App></App>` means the same, but is longer |

### Why a separate file?

1. **One component per file** is the near-universal convention. Easy to find,
   easy to review, small diffs.
2. **File name = component name**, in **PascalCase** (`App.tsx`,
   `StatusBar.tsx`). Anyone can find a component by name.
3. **Fast Refresh needs it.** React's hot reload swaps a file's components
   **while keeping state**, but only for files that export **only components**.
   `main.tsx` starts the app (`createRoot`) rather than exporting a component,
   so editing it causes a full reload. Editing `App.tsx` is hot-swapped. Try it:
   with `npm run dev` running, change `Notepad` in `App.tsx` and save.

### Named vs default exports

```tsx
export function App() {} // named export  → import { App } from './App'
export default function App() {} // default export → import App from './App'
```

Both are common, and React's own docs use `default`. Many teams (and style
guides like Google's TypeScript guide) prefer **named** exports because:

- The name is fixed. With `default`, every importer can pick a different name
  (`import Thing from './App'`), which makes searching the code harder.
- Editors auto-import and rename them more reliably.

We use **named exports** consistently.

---

## Step 5 — The `Editor` and our first state (`useState`)

### `src/renderer/src/Editor.tsx`

```tsx
import { useState } from 'react'

export function Editor() {
  const [text, setText] = useState('')

  return <textarea value={text} onChange={(e) => setText(e.target.value)} />
}
```

### `App.tsx` now shows it

```tsx
import { Editor } from './Editor'

export function App() {
  return <Editor />
}
```

### Line by line

**`import { useState } from 'react'`**: `useState` is a **hook**, a special
React function that gives a component a "power", here **memory**.

**`const [text, setText] = useState('')`**

This is the most important line in React. Piece by piece:

| Part                    | Meaning                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| `useState('')`          | "Give this component a piece of **state**, starting as `''` (empty text)"                         |
| Returns                 | A pair: **`[current value, function to change it]`**                                              |
| `[text, setText] = ...` | **Array destructuring**: unpack the pair into two names. Python: `text, set_text = use_state('')` |
| `text`                  | The current text (a `string`, inferred from `''`)                                                 |
| `setText`               | Call this to change it, e.g. `setText('hi')`                                                      |

The names are our choice. The convention is **`[thing, setThing]`**.

**Why can't we use a normal variable?** Remember that React **re-runs the whole
function** on every update (Step 0). A normal variable would be **reset to `''`
every time**:

```tsx
function Editor() {
  let text = ''   // ❌ starts over on every render: forgets what you typed
  ...
}
```

`useState` stores the value **outside** the function, inside React, and hands
it back on each re-run. That's how a function "remembers".

**`<textarea value={text} onChange={...} />`**

- `<textarea>` is HTML's multi-line text box (`<input>` is single-line).
- **`value={text}`**: the box shows **exactly** our state. `{ }` in JSX means
  "a TypeScript expression goes here" (like `{}` in a Python f-string).
- **`onChange={...}`**: a function React calls **on every keystroke**.

**`(e) => setText(e.target.value)`**

| Part             | Meaning                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `(e) => ...`     | An arrow function (Lesson 2) taking `e`, the **event**                                                                       |
| `e`              | Information about what happened. TypeScript **infers** its type as `ChangeEvent<HTMLTextAreaElement>`, so we didn't write it |
| `e.target`       | The element the event happened on: our textarea                                                                              |
| `e.target.value` | The textarea's text **including** the key just pressed (a `string`)                                                          |
| `setText(...)`   | Save it into state                                                                                                           |

### What happens when you press a key

```
1. You press "h"
2. The browser fires a change event → React calls onChange(e)
3. setText('h')          ← state changes
4. React re-runs Editor() → useState now returns 'h'
5. JSX says <textarea value="h">
6. React compares with last time → updates the textarea
```

This loop (**event → set state → re-render → screen updates**) is how
**every** React interaction works. Buttons, menus, and dark mode will all follow it.

### "Controlled" component

Because `value` comes from **our state**, React is the **single source of
truth** for the text. This is called a **controlled component**.

**Try removing `onChange`:** the box becomes **read-only**. Typing fires no
update, so the state stays `''`, and React keeps resetting the box to `''`.
(React also warns in the console.) That shows who's in control.

The alternative, an **uncontrolled** component, lets the browser keep the text
and you read it when needed. Controlled is the standard when **other parts
of the UI depend on the value**, like our status bar (next step).

### Hooks: two rules

1. Call hooks only **at the top level of a component**: not inside `if`,
   loops or nested functions.
2. Call them only from **components** (or your own hooks, M4).

React identifies each `useState` **by its call order**, so an `if` that skips one
would mix up which state is which. Hook names always start with `use`.

### Run it

`npm run dev`, then type in the box: it works like any text field. It's tiny
and unstyled for now; styling comes in a later step.

---

## Step 6 — `StatusBar`, props, and "lifting state up"

### The problem

The status bar needs `text`, but `text` lives **inside** `Editor`'s
`useState`. In React, a component's state is **private**: siblings can't read
it.

**The standard fix: move ("lift") the state up to the closest common
parent**, which is `App`, and pass it **down** to both children as **props**.

```
Before:                          After:
App                              App            ← owns text
└── Editor  ← owns text          ├── Editor     ← gets text + onChange
                                 └── StatusBar  ← gets text
```

### `StatusBar.tsx`

```tsx
export function StatusBar({ text }: { text: string }) {
  return (
    <div>
      Lines: {text.split('\n').length} · Characters: {text.length}
    </div>
  )
}
```

**`({ text }: { text: string })`**: React passes a component **one object**
containing all its props. Two things happen here:

| Part                         | Meaning                                                             |
| ---------------------------- | ------------------------------------------------------------------- |
| `{ text }` (left)            | **Destructuring**: pull `text` out of the props object              |
| `: { text: string }` (right) | The **type** of the props object: it has a `text` that's a `string` |

Python analogy: `def status_bar(*, text: str)`, a keyword-only argument.

**`text.split('\n').length`**: split the text at every newline (`\n`) into an
array of lines, then count them. Python: `len(text.split('\n'))`.

**`text.length`**: the number of characters. Python: `len(text)`.

**`{...}` in JSX** inserts the value into the page: `Lines: 3 · Characters: 42`.

The status bar **holds no state**. It just displays what it's given. A
component like that, with the same props → same output, is easy to reason
about and test (M5).

**Why "Lines: 3" and not "3 lines"?** "3 lines" would need extra code to
avoid "1 lines". The label style avoids the problem, and it's how editors like
VS Code word their status bars.

### `Editor.tsx`: from owning state to receiving props

```tsx
type EditorProps = {
  text: string
  onChange: (text: string) => void
}

export function Editor({ text, onChange }: EditorProps) {
  return <textarea value={text} onChange={(e) => onChange(e.target.value)} />
}
```

**`type EditorProps = { ... }`** defines a **named type** for the props.
Python analogy: a `TypedDict` or `@dataclass`.

| Prop       | Type                     | Meaning                                                                            |
| ---------- | ------------------------ | ---------------------------------------------------------------------------------- |
| `text`     | `string`                 | What to show                                                                       |
| `onChange` | `(text: string) => void` | A **function** that takes a string and returns nothing (`void` ≈ Python `-> None`) |

**Inline vs named prop types:** `StatusBar` has one prop, so an inline type is
fine. `Editor` has two, and a named `EditorProps` type keeps the signature
readable. Both are common.

**The `onChange` prop** is a **callback** (Lesson 2): the parent passes a
function, and `Editor` calls it with the new text. This is how a child **sends changes
up**. `Editor` no longer knows or cares **where** the text is stored.

> Notice the textarea's own `onChange` (a browser event, receives `e`) is
> different from **our** `onChange` prop (receives the plain string). Using
> the same name is a common React convention: "this component's change event".

### `App.tsx`: the owner

```tsx
export function App() {
  const [text, setText] = useState('')

  return (
    <>
      <Editor text={text} onChange={setText} />
      <StatusBar text={text} />
    </>
  )
}
```

**`text={text}`** passes our state as the `text` prop. JSX attributes are props.

**`onChange={setText}`**: we pass `setText` **itself** (no `()`, Lesson 2). Its
signature already matches `(text: string) => void`, so no wrapper is needed.

**`<> ... </>`** is a **Fragment**. A component must return **one** root
element, but we have two side by side. A Fragment groups them **without adding
an extra `<div>` to the page**. (`return (...)` with parentheses just lets JSX
span multiple lines.)

### One-way data flow, now for real

```
           App  (text = "hi")
          /    \
   text ↓ /      \ ↓ text
  Editor          StatusBar
     │ onChange("hi!") ↑
     └─────────────────┘ goes up to App → setText → both re-render
```

1. You type → `Editor` calls `onChange('hi!')`
2. That's `setText` in `App` → state changes
3. `App` re-runs → passes the new `text` to **both** children
4. Both update. They can never disagree, because there's **one source of truth**.

### Why bother? (It looks like ceremony for a counter)

**The alternative is copies that must stay in sync.** If `Editor` and
`StatusBar` each kept their own `text`, every change would have to update both by
hand. The first time someone adds a new way to change the text and forgets one
copy, the status bar shows the wrong count. That's the **stale copy** bug, the
same thing as keeping one value in two Python objects and updating only one.

**With one owner, there's nothing to keep in sync.** There's only one `text`.

**It pays off in the coming milestones**, because many features need the same text:

| Feature                            | Milestone | Uses `text` to…                         |
| ---------------------------------- | --------- | --------------------------------------- |
| Status bar                         | M2 (now)  | display counts                          |
| Save                               | M3        | write it to disk                        |
| **Open file**                      | M3        | **replace** it with the file's contents |
| `*` in title (unsaved changes)     | M4        | compare with the saved version          |
| "Discard changes?" prompt          | M4        | check whether it changed                |
| Word count, find and replace, tabs | later     | read or change it                       |

For example, **Open file** becomes one line, `setText(fileContents)`, and the
editor, status bar and title all update by themselves. Without a single owner,
Open would have to know about and update every component that shows the text.

**Debugging is simpler too:** if a component shows something wrong, look at
what its parent passed it. Data only flows **down**, so you trace it **up**
to the one place it lives.

### TypeScript protects props

Forgetting a required prop:

```tsx
<Editor text="hi" />
// error TS2741: Property 'onChange' is missing in type '{ text: string; }'
//               but required in type 'EditorProps'.
```

In plain JavaScript, this would only fail at runtime, when you type and nothing happens.

### Edge case found: emoji count as 2 characters

We tested the counting logic with a few inputs:

| Text         | Lines | `text.length`                                            |
| ------------ | ----- | -------------------------------------------------------- |
| `''` (empty) | 1     | 0                                                        |
| `'hi'`       | 1     | 2                                                        |
| `'a\nb'`     | 2     | 3 (the newline counts)                                   |
| `'a\n'`      | 2     | 2 (cursor sits on an empty 2nd line, like other editors) |
| `'😀'`       | 1     | **2** ❗                                                 |

**Why?** JavaScript strings are stored in **UTF-16**, where each unit is 16 bits.
Common characters take one unit, but emoji and some scripts take **two**
(a "surrogate pair"). `.length` counts **units**, not visible characters.
(Python 3's `len('😀')` is `1`, because Python counts code points.)

This is a known JS pitfall. We'll fix it properly when we write **tests** for the
counting logic in M5: write a failing test first, then fix the code.

### Run it

`npm run dev`, then type. The counts update on every key press.

---

## Step 7 — Styling with CSS

**CSS** (Cascading Style Sheets) controls how HTML **looks**: sizes, colors,
fonts, layout. A CSS file is a list of **rules**:

```css
selector {
  /* WHICH elements */
  property: value; /* WHAT to change */
}
```

### Choosing how to style (the options)

| Approach                               | How                                                                          | Notes                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Plain global CSS                       | One `.css` file for the whole page                                           | Simple, but class names can clash as the app grows         |
| **CSS Modules**                        | `Editor.module.css` per component; class names are made unique automatically | **Built into Vite**, no dependency. Real CSS               |
| Tailwind CSS                           | Utility classes in JSX: `className="flex-1 p-3"`                             | Very popular, but adds a dependency and its own vocabulary |
| CSS-in-JS (styled-components, Emotion) | Styles written in TS                                                         | Declining in popularity; extra runtime cost                |

**Our choice:** a small **global** file for page-wide basics, plus **CSS
Modules** for each component. No new dependencies, you learn real CSS (which
underlies every option), and styles stay next to their component.

### `global.css`: the page-wide basics

```css
:root {
  color-scheme: light dark;
  font-family: system-ui, sans-serif;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body,
#root {
  height: 100%;
  margin: 0;
}

#root {
  display: flex;
  flex-direction: column;
}
```

| Rule                                                | Meaning                                                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `:root`                                             | The top-level `<html>` element. Settings here are inherited by everything                                                                                           |
| `color-scheme: light dark`                          | "This page supports both." The browser uses **light or dark colors for the background, text and text box, following the OS setting**. That's a free basic dark mode |
| `font-family: system-ui, sans-serif`                | Use the OS's own UI font (San Francisco on Mac, Segoe on Windows). The list is **fallbacks**: if the first isn't available, use the next                            |
| `*, *::before, *::after { box-sizing: border-box }` | `*` = every element. Make `width`/`height` **include** padding and border. Without it, `100%` + padding overflows. Nearly every project starts with this "reset"    |
| `html, body, #root { height: 100%; margin: 0 }`     | A comma = "all of these". Make the page fill the **whole window** (by default it's only as tall as its content) and remove the browser's default 8px margin         |
| `#root`                                             | `#` = "element with this **id**" (our `<div id="root">`)                                                                                                            |
| `display: flex; flex-direction: column`             | Stack children **vertically** using **Flexbox** (below)                                                                                                             |

### Flexbox: the layout in one idea

`display: flex` makes an element a **flex container**: it lays out its
children in a row, or with `flex-direction: column`, a **column**.

```
#root (flex column, 100% tall)
┌──────────────────────────┐
│ textarea   flex: 1       │ ← grows to fill all remaining space
│                          │
│                          │
├──────────────────────────┤
│ status bar (natural size)│ ← only as tall as its text
└──────────────────────────┘
```

`flex: 1` on the textarea means "**take all leftover space**". The status bar
keeps its natural height, so it's pinned to the bottom. Resize the window and
the layout adapts.

Flexbox is the most common layout tool in modern CSS. (Its sibling **Grid**
handles 2-D layouts.)

### `Editor.module.css`

```css
.editor {
  flex: 1;
  padding: 12px;
  border: none;
  outline: none;
  resize: none;
  font:
    14px/1.5 ui-monospace,
    monospace;
}
```

| Property                                 | Meaning                                                                                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `.editor`                                | `.` = "elements with this **class**"                                                                                               |
| `flex: 1`                                | Fill the remaining height (above)                                                                                                  |
| `padding: 12px`                          | Space **inside** the box, between the edge and the text                                                                            |
| `border: none; outline: none`            | Remove the default border and the blue focus ring. The editor **is** the window, like other notepads                               |
| `resize: none`                           | Hide the drag-to-resize handle; the layout controls its size                                                                       |
| `font: 14px/1.5 ui-monospace, monospace` | Shorthand: size **14px**, line height **1.5×**, monospace font (every character the same width, the usual choice for text editors) |

(Prettier formatted the `font` line across three lines; that's its style for
comma lists.)

> **Accessibility note:** removing `outline` is OK **here** because the
> editor fills the window and the cursor shows focus. On buttons and links,
> never remove focus outlines: keyboard users need them to see where they
> are.

### `StatusBar.module.css`

```css
.statusBar {
  padding: 4px 12px;
  border-top: 1px solid #8884;
  font-size: 12px;
}
```

- `padding: 4px 12px`: two values = **top/bottom** 4px, **left/right** 12px.
- `border-top: 1px solid #8884`: a thin line separating it from the editor.
  `#8884` = hex color: gray `888` + alpha `4` (about 25% opacity), so it looks
  right in **both** light and dark mode.

### Connecting CSS to components

```tsx
import styles from './Editor.module.css'
// ...
<textarea className={styles.editor} ... />
```

**How CSS Modules work:** Vite reads the `.module.css` file and **renames every
class** to something unique, like `.editor` → `._editor_1x3fz_1`. The import
gives you an object mapping your names to the real ones:

```ts
styles.editor // "_editor_1x3fz_1"
```

So two components can both have a `.title` class and **never clash**. The `.module.css`
suffix turns this on; plain `.css` files (like `global.css`) stay global.

**`className`, not `class`:** in JSX it's `className`, because `class` is a
reserved word in JavaScript.

**`main.tsx`**: `import './global.css'` is a **side-effect import**: it
doesn't import a value, it just tells Vite "include this CSS in the page".

### TypeScript and CSS imports: `vite/client`

At first, typecheck failed:

```
error TS2307: Cannot find module './Editor.module.css' or its corresponding type declarations.
```

TypeScript only understands TS/JS files. Vite ships type declarations saying
"importing a `.module.css` gives an object of class names", so we load them
in `tsconfig.web.json`:

```json
"types": ["vite/client"],
```

Only the **renderer** config gets it; main never imports CSS.

### Real-world bug: the security policy blocked our styles

After styling, `npm run dev` showed **no styles at all**, and the console said:

```
Applying inline style violates the following Content Security Policy directive 'default-src 'self''.
```

**Why:** in **dev** mode, Vite injects CSS as inline `<style>` tags (so it
can hot-swap them). Our CSP `default-src 'self'` allows only **files** from our
app, not inline styles. The **production** build was fine: it outputs a separate
`assets/index-….css` file, which `'self'` allows. Always test **both** modes.

**Fix**, in `index.html`:

```html
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; style-src 'self' 'unsafe-inline'"
/>
```

| Directive                          | Meaning                                                  |
| ---------------------------------- | -------------------------------------------------------- |
| `default-src 'self'`               | Default for everything: only our own files               |
| `style-src 'self' 'unsafe-inline'` | For **styles** only: our files **plus** inline `<style>` |

Scripts still fall under `default-src 'self'`, so **inline scripts remain
blocked**, and that's where the real danger is. Injected CSS can at worst change
how things look; injected scripts could run code. This is exactly the policy the
official electron-vite template uses. After the fix: **0** CSP errors.

### Run it

`npm run dev`. The editor fills the window, with a thin status bar at the
bottom. Switch macOS between light and dark (**System Settings → Appearance**)
and the app follows.

---

## Step 8 — Wrap-up

### What each change did to the window

| Change                                            | Effect                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `html, body, #root { height: 100%; margin: 0 }`   | Page fills the whole window                                                           |
| `#root { display: flex; flex-direction: column }` | Editor and status bar stack top to bottom                                             |
| `.editor { flex: 1 }`                             | The text area takes all remaining space, which is the change that made it full-window |
| `border: none; outline: none; resize: none`       | It looks like the window itself, not a box inside it                                  |

Try deleting one rule at a time with `npm run dev` running to see its job.

### Files in the renderer now

```
src/renderer/
├── index.html            # empty <div id="root"> + script tag + CSP
└── src/
    ├── main.tsx          # starts React, loads global.css
    ├── global.css        # page-wide layout and theme
    ├── App.tsx           # owns the text state
    ├── Editor.tsx        # the text area (props: text, onChange)
    ├── Editor.module.css
    ├── StatusBar.tsx     # line and character count (props: text)
    └── StatusBar.module.css
```

### Docs updated

- `ROADMAP.md`: M2 ticked. The emoji-count bug is noted under M5, so it isn't
  forgotten.
- `CLAUDE.md`: React is in the stack; component conventions (one per file,
  PascalCase, named exports, sibling `.module.css`, state in the closest common
  parent); which tsconfig covers which folder; the exact CSP rule (inline
  **styles** only, never scripts).
- `README.md`: mentions React and the components folder.

Keeping these in sync **in the same PR** as the code is standard practice:
docs that lag behind the code mislead contributors (human and AI).

### Commit, push, PR

```bash
git add -A
git commit -m "feat: add React editor with status bar"
git push -u origin feat/editor-ui
```

This is a `feat:` (a user-visible feature), not `chore:`.

On GitHub: **Compare & pull request** → title
`feat: add React editor UI with status bar` → **Squash and merge** → keep the
branch. Then:

```bash
git checkout main && git pull
```

### What you learned in Lesson 4

- What React is, `UI = f(state)`, and why it's the industry standard
- `react` vs `react-dom`; optional peer dependencies
- Vite plugins; why React's plugin runs only for the renderer
- Two TypeScript configs (`lib`, `types`, `jsx`), project references, `tsc --build`
- `createRoot`, `StrictMode`, the non-null assertion `!`
- Components: capitalized, return JSX, one per file, named exports
- State with `useState`; controlled components; the two rules of hooks
- Props, callbacks, lifting state up, one-way data flow, Fragments
- UTF-16 and why `'😀'.length === 2`
- CSS basics, Flexbox, CSS Modules, `color-scheme` for dark mode
- CSP in dev vs production; why inline styles are acceptable but inline scripts aren't

---

**Next lesson:** Lesson 5 (M2.5) — window opacity and background color, which
introduces the preload bridge and IPC. Then Lesson 6 (M3): **open and save
real files**.
