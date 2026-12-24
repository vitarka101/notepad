# Lesson 2 — Building the project skeleton, one file at a time

> Goal: get an empty Electron window on screen, writing every file by hand so
> you understand each piece. (Templates like `npm create @quick-start/electron`
> generate all of this at once. We're doing it slowly on purpose.)

---

## Step 1 — `package.json`: the project's ID card

Every Node project starts with a `package.json` at its root. It tells npm and
other tools what the project is, which libraries it needs, and which commands
it has.

**Python equivalent:** `pyproject.toml`.

```json
{
  "name": "notepad",
  "version": "0.1.0",
  "description": "A simple, cross-platform desktop notepad",
  "license": "MIT",
  "private": true
}
```

It's written in **JSON** (JavaScript Object Notation): `"key": value` pairs
inside `{ }`. It looks like a Python dict, but JSON is strict: keys need double
quotes, there are no trailing commas, and there are no comments.

| Line                 | Meaning                                                                                                                                                                                                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"name": "notepad"`  | The project's name. Lowercase, no spaces (an npm rule).                                                                                                                                                                                                                                  |
| `"version": "0.1.0"` | Uses **semantic versioning**, `MAJOR.MINOR.PATCH`. `0.x` means "early, things may still change". `1.0.0` will be the first stable release.                                                                                                                                               |
| `"description"`      | One line about the project. Shown on GitHub and npm.                                                                                                                                                                                                                                     |
| `"license": "MIT"`   | Tells people what they may do with the code. **MIT** is the most popular open-source license: anyone can use, change and sell it, as long as they keep the copyright notice. (Alternatives: **Apache-2.0** adds patent protection; **GPL-3.0** forces derived work to stay open source.) |
| `"private": true`    | Stops anyone from accidentally publishing this to the npm registry. npm is for _libraries_ other code imports. Ours is an _app_ people download, so it never goes there. This has nothing to do with GitHub visibility, and the code stays open source.                                  |

### Semantic versioning in one table

| Change                      | Bump  | Example       |
| --------------------------- | ----- | ------------- |
| Bug fix, nothing breaks     | PATCH | 0.1.0 → 0.1.1 |
| New feature, nothing breaks | MINOR | 0.1.1 → 0.2.0 |
| Breaking change             | MAJOR | 0.2.0 → 1.0.0 |

> **Usually generated:** `npm init -y` creates this file with defaults. We
> wrote it by hand so every line makes sense.

**Coming next in this file:** `"scripts"` (our commands, like `npm run dev`),
`"main"` (which file Electron starts), and `"devDependencies"` (the libraries
we install).

---

## Step 2 — Installing Electron (our first dependency)

```bash
npm install --save-dev electron
```

| Part                       | Meaning                                                       |
| -------------------------- | ------------------------------------------------------------- |
| `npm install`              | Download a library from the npm registry (like `pip install`) |
| `--save-dev` (short: `-D`) | Record it as a **dev dependency** in `package.json`           |
| `electron`                 | The package name                                              |

### What changed: 3 things

**1. `package.json` got a new section**

```json
"devDependencies": {
  "electron": "^45.8.2"
}
```

- `45.8.2` is the version that was installed.
- `^` (caret) means "any **45.x.x**, but never 46": accept newer minor and
  patch versions, which shouldn't break anything (semver from Step 1), but
  never a major version, which might.

**dependencies vs devDependencies**

|          | `dependencies`                      | `devDependencies`                          |
| -------- | ----------------------------------- | ------------------------------------------ |
| Meaning  | Code your app needs _while running_ | Tools needed only to _build or develop_ it |
| Examples | React (later)                       | TypeScript, Vite, ESLint                   |

Electron is a dev dependency, which seems odd since the app runs _on_ it. The
reason: when we package the app for users, the packaging tool bundles its own
copy of Electron. The Electron docs say to install it this way.

**2. `node_modules/` appeared**

This is where downloaded libraries live, like a Python `venv/site-packages`,
but **per project** and created automatically. Electron needed 12 helper
packages, so there are 13 folders.

The large Electron app itself (100+ MB) downloads the first time Electron runs,
and is stored in a shared cache outside the project.

**Never commit `node_modules/`.** It's huge, specific to your OS, and anyone
can recreate it by running `npm install`.

**3. `package-lock.json` appeared**

`package.json` says "electron, any 45.x". The **lockfile** records the
_exact_ version of every package (including the 12 helpers), plus a
checksum (`integrity`) to detect tampering.

| File                | Says                                                | Who edits it            |
| ------------------- | --------------------------------------------------- | ----------------------- |
| `package.json`      | "I want electron ^45" (a range)                     | You                     |
| `package-lock.json` | "Exactly 45.8.2, from this URL, with this checksum" | npm only, never by hand |

**Always commit the lockfile.** Then every contributor and the CI server
installs _exactly_ the same versions, so a bug can't depend on whose computer
ran the install. (Python equivalent: `poetry.lock` / `uv.lock`.)

---

## Step 3 — `.gitignore`: what git should never track

```gitignore
node_modules/
.DS_Store
.claude/settings.local.json
```

| Line                          | Why ignore it                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------- |
| `node_modules/`               | Huge, regenerated by `npm install` (see Step 2)                                               |
| `.DS_Store`                   | A hidden file macOS creates in every folder to remember view settings; junk for everyone else |
| `.claude/settings.local.json` | _Your_ personal Claude Code settings; `.local` means not shared                               |

Each line is a pattern. A trailing `/` means "this folder". You can check that
it works with `git status`: `node_modules/` no longer shows up.

We'll add more lines later (e.g. build output folders) as they appear.

---

## Step 4 — Our first window (plain JavaScript)

We start in plain JS so you see Electron alone, with no build tools. We'll
convert it to TypeScript once a build tool is in place.

### `src/main/index.js`

```js
const { app, BrowserWindow } = require('electron')

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 800, height: 600 })
  win.loadURL('data:text/html,<h1>Hello from Notepad</h1>')
})
```

This file is the **main process** (Lesson 1): the Node side, our "server".

**Line 1: `const { app, BrowserWindow } = require('electron')`**

- `require('electron')` loads the Electron library. Python: `import electron`.
- `{ app, BrowserWindow } = ...` is **destructuring**: take two things out of
  what was loaded. Python: `from electron import app, BrowserWindow`.
- `const` declares a variable that can't be reassigned. JS has three keywords:

  | Keyword | Use                                               |
  | ------- | ------------------------------------------------- |
  | `const` | **Default choice.** Can't be reassigned           |
  | `let`   | Only when you _need_ to reassign (e.g. a counter) |
  | `var`   | Old and buggy scoping. **Never use it**           |

- `require` is the older module style (**CommonJS**). The modern style is
  `import { app, BrowserWindow } from 'electron'` (**ES modules**). We'll switch to
  `import` with TypeScript in the next steps; `require` works here with no
  setup.

**Line 3: `app.whenReady().then(() => { ... })`**

- `app` represents the whole application (its life cycle: starting, quitting).
- You can't create windows until Electron has finished starting up.
  `app.whenReady()` returns a **Promise**: an object meaning "a result that
  will arrive later".
- `.then(fn)` means "when it's ready, run `fn`", where `fn` is any function you
  pass in.
- In our code, **`fn` is the whole `() => { ... }` block**. It's an
  **arrow function**, a function written inline without a name.
  Python: `lambda`, but it can have many lines.
- These two versions are identical:

  ```js
  // Named function, passed by name
  function createWindow() {
    const win = new BrowserWindow({ width: 800, height: 600 })
  }
  app.whenReady().then(createWindow) // no () — pass the function, don't call it

  // Inline arrow function (what we wrote)
  app.whenReady().then(() => {
    const win = new BrowserWindow({ width: 800, height: 600 })
  })
  ```

  Passing a function for someone else to call later is called a
  **callback**. Python: `button.on_click(save)`.

- Python comparison: roughly `await app.when_ready()` and then the body.
  (JS also has `async`/`await`, which we'll use later.)

**Line 4: `const win = new BrowserWindow({ width: 800, height: 600 })`**

- `new BrowserWindow(...)` creates a window. `new` creates an instance of a
  class. Python: `BrowserWindow(width=800, height=600)` (Python has no `new`).
- `{ width: 800, height: 600 }` is an **object**, the JS version of a dict.
  Passing one object of options is the JS way of doing keyword arguments.
- Each window gets its own **renderer process** (a sandboxed Chromium page).

**Line 5: `win.loadURL('data:text/html,<h1>Hello from Notepad</h1>')`**

- `loadURL` tells the window which page to show, like typing in an address bar.
- `data:text/html,...` is a **data URL**: the page's HTML is inside the URL
  itself, so we don't need an HTML file yet. Next step: a real `index.html`.

### `package.json` changes

```json
"main": "src/main/index.js",
"scripts": {
  "start": "electron ."
},
```

| Field        | Meaning                                                                       |
| ------------ | ----------------------------------------------------------------------------- |
| `"main"`     | The entry file. Electron reads this to know which file is the main process    |
| `"scripts"`  | Named commands. `npm start` (or `npm run start`) runs `electron .`            |
| `electron .` | Run Electron on the current folder (`.`); it finds `"main"` in `package.json` |

**Why scripts?** Contributors don't need to remember commands. Every
JS project has `npm start`, `npm test` and so on, so anyone can run any project.
(Python equivalent: `[project.scripts]` or a `Makefile`.) Commands in scripts
also find tools inside `node_modules/` automatically.

### Run it

```bash
npm start
```

A window opens showing **"Hello from Notepad"**. Close it with Cmd+Q.

### What's running? (proof of Lesson 1)

While the app ran, the process list (`pgrep -fl electron`) showed **four
processes** for one app:

| Process                                                       | Role                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------ |
| `Electron .`                                                  | **Main process**: runs our `index.js`                  |
| `Electron Helper --type=gpu-process`                          | Draws graphics using the graphics card                 |
| `Electron Helper --type=utility ... NetworkService`           | Handles networking                                     |
| `Electron Helper (Renderer) --type=renderer --enable-sandbox` | **Renderer**: our page, **sandboxed** (no file access) |

That's the multi-process security model from Lesson 1: the renderer runs
locked down in a sandbox, and only the main process has full access.

### Things we skipped (on purpose, for now)

- **Platform conventions:** on Windows and Linux, apps should quit when the last
  window closes; on macOS they stay running. We'll add that code later.
- **Security options and a preload script:** coming when we add file saving (M3).

---

## Step 5 — A real HTML page for the renderer

### `src/renderer/index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'" />
    <title>Notepad</title>
  </head>
  <body>
    <h1>Hello from Notepad</h1>
  </body>
</html>
```

**HTML** describes a page's structure using **tags**: `<tag>content</tag>`.
Tags nest inside each other like folders.

| Line                                              | Meaning                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `<!doctype html>`                                 | "This is modern HTML5." Without it, browsers fall back to an old compatibility mode  |
| `<html lang="en">`                                | The root of the page. `lang` helps screen readers and spell-checkers (accessibility) |
| `<head>`                                          | Information **about** the page. Not shown on screen                                  |
| `<meta charset="UTF-8" />`                        | Text encoding, so any language and emoji display correctly                           |
| `<meta http-equiv="Content-Security-Policy" ...>` | **Security** (see below)                                                             |
| `<title>Notepad</title>`                          | The window title                                                                     |
| `<body>`                                          | What is actually **shown**                                                           |
| `<h1>...</h1>`                                    | A level-1 heading (big bold text)                                                    |

The `/>` in `<meta ... />` marks a tag with no content and no closing tag.

### Content-Security-Policy (CSP): an industry must-have

`default-src 'self'` means: **this page may only load code and files from
our own app**, so nothing from the internet and no inline scripts.

Why it matters: in a notepad, users open files written by _anyone_. If a
malicious file managed to inject `<script>` into our page, CSP blocks it from
running. Electron's official **security checklist** requires a CSP, and
without one Electron prints a security warning in the console.

### `src/main/index.js` change

```js
win.loadFile('src/renderer/index.html')
```

- `loadURL(url)` loads any web address. `loadFile(path)` loads a file from
  **our app**, with the path relative to the project root.
- Your experiment had two `loadURL` calls in a row. Only the **last** one wins,
  because the second load replaces the first, like typing a new address before the first
  page finishes. We now have a single `loadFile`.

### Why `src/renderer/`?

Our folders now mirror Electron's processes (Lesson 1):

```
src/
├── main/        ← main process (Node: windows, files)
│   └── index.js
└── renderer/    ← renderer process (the page you see)
    └── index.html
```

Later: `src/preload/` (the bridge). Folder names that match the architecture
help new contributors find their way around immediately.

---

## Step 6 — Adding the build tool (electron-vite) and TypeScript

### 6.1 Install

```bash
npm install --save-dev electron-vite vite typescript
```

| Package         | Role                                                                         |
| --------------- | ---------------------------------------------------------------------------- |
| `vite`          | The build tool (Lesson 1, §4)                                                |
| `electron-vite` | Configures Vite for Electron's processes (main, preload, renderer)           |
| `typescript`    | The TypeScript compiler (`tsc`). Used for **type-checking** in the next step |

All three are **dev** dependencies: they build the app; users never need them.

> **"install scripts blocked" warning.** npm can run a package's own scripts
> during install. That's a common attack route (a hijacked package runs
> malware on your machine), so newer npm **blocks them unless you approve**. The
> blocked one, `fsevents`, is an optional macOS file-watching helper. Everything
> works without it, so we leave it blocked.

### 6.2 `electron.vite.config.ts`

```ts
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {},
  renderer: {},
})
```

| Line                                           | Meaning                                                                                                           |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `import { defineConfig } from 'electron-vite'` | The modern **ES module** import (replaces `require`)                                                              |
| `export default ...`                           | "This is what this file provides." The tool reads it. Python: like a module-level variable another script imports |
| `defineConfig({...})`                          | Does nothing at runtime; it gives your editor **autocomplete and type checks** for the config                     |
| `main: {}`                                     | Build the main process with **defaults** (entry: `src/main/index.ts`)                                             |
| `renderer: {}`                                 | Build the renderer with defaults (entry: `src/renderer/index.html`)                                               |

`{}` means "no custom settings". Following the tool's **conventions** keeps the
config tiny. We'll add `preload: {}` in M3, when we create the preload script.

### 6.3 `src/main/index.js` → `src/main/index.ts`

```ts
import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'

app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 800, height: 600 })
  const devServerUrl = process.env.ELECTRON_RENDERER_URL

  if (devServerUrl) win.loadURL(devServerUrl)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
})
```

**Line 1: `import { join } from 'node:path'`**

- `node:path` is Node's built-in path module. Python: `os.path`.
- `join` combines path pieces with the right separator (`/` on Mac, `\` on
  Windows). Python: `os.path.join`.
- The `node:` prefix makes it clear this is a **built-in** Node module, not
  something from npm. It's the modern recommended style.

**Line 2: `import { app, BrowserWindow } from 'electron'`**: same as our old
`require`, in modern syntax. (`.ts` files use `import`.)

**Line 6: `const devServerUrl = process.env.ELECTRON_RENDERER_URL`**

- `process.env` holds the **environment variables**. Python: `os.environ.get(...)`.
- In **dev mode**, electron-vite starts a local web server for the page and
  puts its address (`http://localhost:5173`) in this variable.
- In a **built app** there's no server, so the variable is `undefined`
  (JS's "no value", like Python's `None`).

**Lines 8–9: `if (...) ... else ...`**

- Dev: load the page from the **dev server**, which gives us **hot reload**
  (edit HTML or CSS and the window updates instantly).
- Built: load the **built file** from disk.
- Python: `if dev_server_url: ... else: ...`. JS needs `( )` around the
  condition; with one statement per branch, `{ }` braces are optional.

**`join(__dirname, '../renderer/index.html')`**

- `__dirname` = the folder of the **running** file. After building, that's
  `out/main/`, so `../renderer/index.html` → `out/renderer/index.html`.
- Python equivalent: `os.path.dirname(__file__)`.

### 6.4 `package.json` changes

```json
"main": "out/main/index.js",
"scripts": {
  "dev": "electron-vite dev",
  "build": "electron-vite build",
  "start": "electron-vite preview"
},
```

| Script          | What it does                            | When to use                           |
| --------------- | --------------------------------------- | ------------------------------------- |
| `npm run dev`   | Dev server + hot reload + opens the app | **Daily development**                 |
| `npm run build` | Compile everything into `out/`          | Before packaging, and in CI           |
| `npm start`     | Build, then run the built version       | Check the "real" app behaves the same |

`"main"` now points at the **built** file `out/main/index.js`. Electron only
runs JavaScript, never TypeScript, so it runs what Vite produced.

### 6.5 What is "hot reload"?

**Hot reload = save a file, and the running app updates by itself.** No
stopping, no restarting, no clicking back to where you were.

**Without it** (our Step 4 setup, `electron .`):

```
edit code → save → Cmd+Q the app → npm start → wait → click back to where you were → check
```

**With it** (`npm run dev`):

```
edit code → save → look (the window has already updated)
```

That's a few seconds saved hundreds of times a day, and it keeps you focused.

**How it works**

1. The **dev server** (`http://localhost:5173`) serves our page to the window,
   the way a website server serves a browser.
2. It **watches** every file the page uses (see 6.6 for which files exactly).
3. When you save, it sends the window a message over a **WebSocket** (a
   connection that stays open so the server can push messages): "this file changed".
4. The page updates.

**Two levels of hot reload**

| Level                            | What happens                                                                           | When                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Full reload**                  | The whole page refreshes (like pressing F5). Anything you typed is lost                | Editing `index.html` (what we have now)                                                |
| **HMR** (Hot Module Replacement) | Only the changed piece of code is swapped in; the rest of the page **keeps its state** | Editing JS/TS and CSS, and React components (React's version is called _Fast Refresh_) |

Example later in the course: you've typed a paragraph into the notepad and
change the status bar's color. With HMR the color updates and **your text stays**.

**What about the main process?**

Hot reload covers the **renderer** (the page). The **main process** (`src/main/`)
can't be swapped while running. The whole Electron app has to restart. With
plain `npm run dev`, you stop (Ctrl+C) and rerun it after editing main-process
code. electron-vite can automate this restart with `electron-vite dev --watch`;
we'll consider adding that once we edit the main process often.

**Try it**

1. `npm run dev`
2. In `src/renderer/index.html`, change `Hello from Notepad` to anything.
3. Save. The window updates within a second.

### 6.6 Which files are watched? (and can code live outside `src/renderer/`?)

**npm is not the one watching.** npm only _starts_ the command in the
`"dev"` script. **Vite** (run by electron-vite) does the watching.

**Vite follows imports, not folders.** It starts at the page entry
(`src/renderer/index.html`) and follows every `import`, then the imports of
_those_ files, and so on. The result is called the **module graph**. Every
file in the graph is watched, **wherever it lives**:

```
src/renderer/index.html
  └─ imports src/renderer/main.tsx
       └─ imports src/shared/config.ts   ← outside renderer/, still watched and hot-reloaded
```

So:

- A config or helper in `src/shared/` (or anywhere in the project) works
  fine **as long as something imports it**.
- A file **nobody imports** never affects the app, even inside `src/renderer/`.
- Industry convention: code used by **both** processes goes in **`src/shared/`**.
  We'll use it in M3 for the types describing file open/save messages.

**Why `src/renderer/` then?** It's an electron-vite **default** (convention
over configuration). You _can_ change it:

```ts
export default defineConfig({
  main: {},
  renderer: { root: 'src/ui' }, // now the page entry is src/ui/index.html
})
```

Most projects keep the defaults: less config, and every electron-vite
developer knows where to look.

**Different kinds of "config" behave differently**

| You change…                                                                | What happens                                                                         |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Code imported by the page (e.g. `src/shared/config.ts`)                    | Hot reload (HMR)                                                                     |
| Code imported by the main process                                          | App must restart (Ctrl+C → `npm run dev`, or `--watch`)                              |
| Build config (`electron.vite.config.ts`)                                   | Vite normally restarts the dev server by itself; if not, restart manually            |
| **User settings** saved while the app runs (e.g. font size in a JSON file) | Not part of the build at all. Our code reads the file at runtime (a later milestone) |

### What a build does

```
src/main/index.ts   ──(strip types, bundle)──►  out/main/index.js
src/renderer/index.html ──────(copy/bundle)──►  out/renderer/index.html
```

Vite **removes the types** and converts `import` into whatever Electron runs.
`out/` is **generated**, so we added it to `.gitignore` (like
`node_modules/`, anyone can regenerate it).

### Important: Vite does NOT check types

Vite only _strips_ types, for speed, and never checks them. Code with a type error
still builds. Checking is TypeScript's (`tsc`) job, which we'll set up next with
a `tsconfig.json`.

---

## Step 7 — Type checking: `tsconfig.json` and `npm run typecheck`

Vite strips types without checking them (Step 6). Now we add the **checker**.

### 7.1 Type definitions for Node: `@types/node`

```bash
npm install --save-dev @types/node@24
```

TypeScript only knows what's in the language itself. It doesn't know what
`process`, `__dirname` or `node:path` are. **Type definition packages** describe
other code's types. The `@types/...` packages are a huge community collection
(**DefinitelyTyped**). Python equivalent: stub packages like `types-requests`.

**Why `@24` and not the latest?** The types should match the Node that **runs**
our code. That's the Node **inside Electron**, not the one on your computer:

| Node                    | Version | Runs                               |
| ----------------------- | ------- | ---------------------------------- |
| Your system (`node -v`) | 26      | npm, Vite, tsc (development tools) |
| Inside Electron 45      | **24**  | **Our app's main process**         |

We checked with
`ELECTRON_RUN_AS_NODE=1 npx electron -e "console.log(process.versions.node)"`.
Matching versions means TypeScript stops you from using a Node 26 feature that
Electron's Node 24 doesn't have.

(Electron ships its own types inside the `electron` package, so it needs no
`@types/electron`.)

### 7.2 `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "esnext",
    "module": "esnext",
    "moduleResolution": "bundler",
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true
  },
  "include": ["src/main", "electron.vite.config.ts"]
}
```

`tsconfig.json` tells TypeScript **which files** to check and **how strictly**.
Every TS project has one. Python equivalent: the `[tool.mypy]` section in
`pyproject.toml`.

| Option                          | Meaning                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `"target": "esnext"`            | Assume the newest JavaScript features are available (Electron's Chromium and Node are modern)             |
| `"module": "esnext"`            | We write modern `import`/`export`                                                                         |
| `"moduleResolution": "bundler"` | Find imported files **the way Vite does**. Use this whenever a bundler builds your code                   |
| `"types": ["node"]`             | Load the Node types from 7.1. (TypeScript 6+ loads **no** `@types` automatically; you list what you need) |
| **`"strict": true`**            | Turn on **all** the strict checks. Most important line (below)                                            |
| `"noEmit": true`                | **Only check**, don't write `.js` files. Vite does the building; `tsc` only checks                        |
| `"isolatedModules": true`       | Warn about TS features that a fast file-by-file tool like Vite can't handle. Vite's docs recommend it     |
| `"skipLibCheck": true`          | Don't type-check the libraries inside `node_modules/`. Faster, and their bugs aren't ours to fix          |
| `"include": [...]`              | Which files to check: the main process and our Vite config                                                |

**`strict: true`, the most important line.** Among other checks, it turns on:

- **`strictNullChecks`**: a value that might be `undefined` must be handled before
  use. This catches the most common JS bug (Python's equivalent:
  `'NoneType' object has no attribute ...`).
- **`noImplicitAny`**: every value needs a known type. TypeScript won't silently
  give up.

For example, our code already handles this correctly:

```ts
const devServerUrl = process.env.ELECTRON_RENDERER_URL // type: string | undefined
if (devServerUrl) win.loadURL(devServerUrl) // inside the if: string ✅
```

If you wrote `win.loadURL(devServerUrl)` **without** the `if`, strict mode would
report that it might be `undefined`. New projects should always start strict,
because turning it on later means fixing hundreds of errors.

**Why `include` lists only `src/main/`:** the renderer has no TypeScript yet.
When it does (M2), it will need **different** settings: browser types (`document`,
`window`) instead of Node types, because the page can't use Node. That's
when we'll split into two configs, the electron-vite standard.

### 7.3 The `typecheck` script

```json
"typecheck": "tsc"
```

`tsc` finds `tsconfig.json` automatically. Run it:

```bash
npm run typecheck
```

- **No output = no errors.** (Unix tradition: silence means success.)
- With an error, for example `const width: number = 'wide'`, you'll see:

  ```
  src/main/_demo.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.
  ```

  That's `file(line,column)`, an error code, and the message.

| Command                        | Checks types? | Builds? | Speed                     |
| ------------------------------ | ------------- | ------- | ------------------------- |
| `npm run dev` / `build` (Vite) | ❌            | ✅      | Very fast                 |
| `npm run typecheck` (tsc)      | ✅            | ❌      | Slower (reads everything) |

Your editor (VS Code) also runs the checker **live** and underlines errors as you
type. `npm run typecheck` is the same check for the terminal, and later for
**CI**, where a type error will block a pull request (M6).

> **TypeScript 7:** we're on TS 7, which is a rewrite of the compiler in Go,
> about 10× faster than older versions. Same language and config, just faster.

---

## Step 8 — Wrap-up: what we built, and finishing with a pull request

### The project so far

```
notepad/
├── src/
│   ├── main/
│   │   └── index.ts          # main process: creates the window (Node side)
│   └── renderer/
│       └── index.html        # the page shown in the window (sandboxed)
├── docs/
│   ├── ROADMAP.md            # milestone checklist
│   └── lessons/              # this course
├── electron.vite.config.ts   # build tool config (defaults)
├── tsconfig.json             # TypeScript checking rules (strict)
├── package.json              # project ID card, scripts, dependencies
├── package-lock.json         # exact versions (never edit by hand)
├── .gitignore                # node_modules/, out/, OS junk
└── README.md

(not in git: node_modules/ and out/, both regenerated by npm install / npm run build)
```

### Commands you now have

| Command             | Does                                         |
| ------------------- | -------------------------------------------- |
| `npm install`       | Install all dependencies (run after cloning) |
| `npm run dev`       | Develop with hot reload                      |
| `npm run build`     | Compile to `out/`                            |
| `npm start`         | Run the built app                            |
| `npm run typecheck` | Check types                                  |

### Commit messages: our history vs the standard

Our branch currently has:

```
3bc4f28 scaffold updated
ae187e2 scaffold updated
3e6ec5d scaffold lessons updated
```

Two problems:

1. **Two commits have identical messages**, so nobody can tell from the history what
   each one changed.
2. **They don't follow Conventional Commits** (Lesson 1, §9).

In the standard style, each message says **what changed** in the imperative ("add",
not "added"):

```
chore: set up electron-vite and typescript
docs: add lessons 1 and 2
```

**The good news:** we don't need to rewrite history. When merging a pull
request, GitHub can **squash**: combine all of a branch's commits into **one** commit
on `main`, with a message you write at merge time. Many open-source projects
require squash merges for exactly this reason: `main` stays clean, one
commit per change.

### Pull requests: how a change reaches `main`

A **pull request (PR)** is a request: "please merge my branch into `main`".
It's where **review** happens: others read the diff, comment, and approve. Later,
CI will also run there automatically (M6).

Open one on GitHub (you're the reviewer for now):

1. Go to `https://github.com/vitarka101/notepad`. GitHub shows a banner,
   **"chore/scaffold had recent pushes" → Compare & pull request**.
2. **Base:** `main` ← **compare:** `chore/scaffold`.
3. **Title** (in Conventional Commits style, because it becomes the squashed
   commit message):
   `chore: scaffold Electron app with electron-vite and TypeScript`
4. **Description**: what and why, plus how to test it:

   ```markdown
   ## What

   - Electron main process opening a window
   - electron-vite build with dev server + hot reload
   - Strict TypeScript with `npm run typecheck`
   - Lessons 1–2 and roadmap

   ## How to test

   npm install
   npm run typecheck
   npm run dev
   ```

5. **Create pull request**, then review the **Files changed** tab yourself.
6. **Merge:** click the arrow next to the merge button → **Squash and merge** →
   confirm.
7. **Keep the branch.** GitHub offers a "Delete branch" button. **This project
   keeps every branch** as a record of each milestone, so don't click it.

Then update your local copy:

```bash
git checkout main
git pull
```

> **Deleting vs keeping branches.** Many teams delete merged branches to keep
> the branch list short, since the work is already in `main`. This project keeps
> them all, so each milestone's branch stays browsable. Both are fine; pick
> one and stay consistent. In **Settings → General**, keep **"Automatically delete
> head branches"** turned **off**.
>
> If a branch is deleted only **locally**, you can restore it from GitHub:
> `git branch --track chore/scaffold origin/chore/scaffold`.

> **Tip:** in the repo's **Settings → General → Pull Requests**, you can allow
> **only** "squash merging". Many open-source projects do this so nobody merges a
> messy history by accident.

### What you learned in Lesson 2

- `package.json`, semantic versioning, the MIT license, `private`
- Dependencies vs dev dependencies, `node_modules/`, the lockfile
- `.gitignore`
- Electron basics: `app`, `BrowserWindow`, the process model (seen live: 4 processes)
- JS basics: `const`/`let`, destructuring, Promises, arrow functions, callbacks
- HTML basics and Content-Security-Policy
- Vite: dev server, hot reload (full reload vs HMR), the module graph, builds
- TypeScript: `tsconfig.json`, `strict`, `@types/*`, `tsc` vs Vite
- Git: branches, Conventional Commits, pull requests, squash merging

---

**Next lesson:** Lesson 3 (M1) — ESLint and Prettier for code quality, plus
`CLAUDE.md` and the README.
