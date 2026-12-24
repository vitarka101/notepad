# Lesson 1 — The tech stack

> Goal: understand every tool we'll use, **why** we use it, and what the
> alternatives are. No code in this lesson.

---

## The big picture

A desktop notepad needs three things:

1. A **window** with a text area, menus and buttons (the UI).
2. Access to your **computer** to open and save files.
3. **Packaging**, so people can download and install it.

Our stack covers all three:

```
┌──────────────────────────────────────────────┐
│ Electron: turns a web page into a desktop app│
│  ┌─────────────────┐   ┌──────────────────┐  │
│  │ Main process    │◄─►│ Renderer (UI)    │  │
│  │ Node.js         │IPC│ React + HTML/CSS │  │
│  │ files, menus,   │   │ what you see     │  │
│  │ windows         │   │                  │  │
│  └─────────────────┘   └──────────────────┘  │
└──────────────────────────────────────────────┘
       All written in TypeScript; built by Vite
```

---

## 1. JavaScript and TypeScript (the language)

**JavaScript (JS)** is the language of web browsers. Every website uses it.

**TypeScript (TS)** is JavaScript with **types** added. You write `.ts` files;
the TypeScript compiler checks them and turns them into plain JS.

```ts
function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

wordCount(42) // ❌ error before you even run the code
```

**Python comparison:** like Python type hints
(`def word_count(text: str) -> int`) with mypy always running. The difference
is that TypeScript actually stops you, and nearly every serious project uses it.

**Why we use it:** in a project with many contributors, types catch bugs early,
give your editor autocomplete, and act as documentation. VS Code, React and
most large JS projects are written in TypeScript.

**Alternatives**

| Option                    | Notes                                         |
| ------------------------- | --------------------------------------------- |
| Plain JavaScript          | Faster to start; bugs only show up at runtime |
| JSDoc type comments in JS | Used by a few projects; rare                  |

---

## 2. Node.js and npm (runtime and package manager)

**Node.js is a runtime**: a program that runs JavaScript files, just like the
`python` program runs `.py` files (`node app.js` ↔ `python app.py`).

**Runtime vs language.** A language (JS/TS) only gives you variables,
functions, loops and so on. It has **no built-in way to touch the disk**.
Abilities like that come from _where the code runs_:

| Runs in          | Provides                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Chrome (browser) | Buttons, text boxes, the page. **No** free file access, so websites can't touch your disk |
| Node.js          | Files, network, starting programs, the OS                                                 |

In Python you never notice this, because `open()` is provided by the `python`
program, and Python code almost always runs there. JavaScript has two common
homes, so it matters which one you're in.

```ts
import { writeFile } from 'node:fs/promises' // ← provided by Node, not by the language
await writeFile('notes.txt', 'hello')
```

**Node is not a compiler or a test tool.** It runs real production software:
servers (Netflix, PayPal), developer tools (npm and Vite are Node programs) and,
through Electron, desktop apps like ours. (The _compiler_ in our stack is
TypeScript's `tsc`, which turns `.ts` into `.js`.)

**How it fits our notepad (the "server" analogy).** In a web app, clicking
Save sends a POST request to a server, which writes the file. Our notepad has
the same shape, but the "server" lives _inside the app on your own computer_:

| Web app                        | Our notepad                           |
| ------------------------------ | ------------------------------------- |
| Web page in the browser        | Renderer (UI)                         |
| POST request                   | IPC message                           |
| Server (run by Node or Python) | Main process (run by Node)            |
| Saves to the server's disk     | Saves to **your** disk, works offline |

Try it:

```bash
node -e "console.log('Hello from Node', 2 + 3)"
```

### npm

**npm** installs libraries ("packages") and runs project scripts.

| Python                                | Node                                                |
| ------------------------------------- | --------------------------------------------------- |
| `pip install x`                       | `npm install x`                                     |
| `requirements.txt` / `pyproject.toml` | `package.json`                                      |
| `poetry.lock`                         | `package-lock.json`                                 |
| `venv/`                               | `node_modules/` (created per project automatically) |
| `make test`                           | `npm run test`                                      |

**Alternatives**

| Option   | Notes                                            |
| -------- | ------------------------------------------------ |
| **pnpm** | Faster, uses less disk; popular in big monorepos |
| **Yarn** | Older alternative to npm                         |
| **Bun**  | Newer, very fast all-in-one tool                 |

**Our choice: npm.** It comes with Node, so every contributor already has it.
That makes it the safest default for an open-source project.

---

## 3. React (the UI library)

Building a UI by hand means telling the page, step by step, "find this element
and change its text". That gets messy fast.

With **React**, you describe _what the UI should look like_ for the current
data. When the data changes, React updates the screen for you.

```tsx
function StatusBar({ text }: { text: string }) {
  return <div>{text.length} characters</div>
}
```

Key ideas:

- **Component**: a function that returns UI. Apps are built from small ones,
  like LEGO bricks.
- **Props**: inputs to a component (like function arguments). Above, `text`
  is a prop.
- **State**: data that changes over time, like the text you're typing. When
  state changes, React re-runs the component and updates the screen.
- **JSX**: the HTML-like syntax inside TypeScript. Files using it end in `.tsx`.

**Python comparison:** a component is like a function that takes data and
returns an HTML template, except React re-runs it automatically whenever the
data changes.

**Why we use it:** it's the most widely used UI library in industry by a big
margin. Most contributors already know it, and it has the largest ecosystem
of libraries.

**Alternatives**

| Option      | Notes                                              |
| ----------- | -------------------------------------------------- |
| **Vue**     | Gentler learning curve; popular in Asia and Europe |
| **Svelte**  | Less code; compiles away at build time             |
| **Solid**   | React-like syntax, very fast                       |
| **Angular** | Large full framework; mostly used in big companies |

---

## 4. Vite (the build tool)

Browsers can't run TypeScript or JSX directly. A **build tool**:

- converts TS and JSX into plain JS
- bundles many files into a few
- runs a **dev server** with **hot reload**: save a file and the app updates
  instantly, without a restart

**Vite** (pronounced "veet", French for "fast") is the current standard.

**Alternatives**

| Option                | Notes                                             |
| --------------------- | ------------------------------------------------- |
| **Webpack**           | The previous standard; slower, more configuration |
| **esbuild / Rollup**  | Lower-level tools (Vite uses both internally)     |
| **Parcel, Turbopack** | Other bundlers; less common                       |

---

## 5. Electron (the desktop part)

**Electron** packages your web app together with a built-in Chrome browser and
Node.js. The result is a real desktop app for **macOS, Windows and Linux** from
one codebase.

Built with Electron: **VS Code, Slack, Discord, Obsidian, Figma (desktop) and
the Claude desktop app**.

### The most important idea: processes

An Electron app is split into separate parts that **cannot** access each
other directly.

| Part                 | Runs in               | Can do                                           | Our folder      |
| -------------------- | --------------------- | ------------------------------------------------ | --------------- |
| **Main process**     | Node.js               | Create windows and menus, read and write files   | `src/main/`     |
| **Renderer process** | Chromium (a web page) | Show the UI (React)                              | `src/renderer/` |
| **Preload script**   | Between the two       | Exposes a small, safe set of functions to the UI | `src/preload/`  |

They talk using **IPC** (inter-process communication), which means sending
messages back and forth.

### Why separate them? Security

The UI displays content. If the UI could also delete files, then any bug, or any
malicious text it happened to display, could delete files too. So the UI
**can't** touch the file system. It can only _ask_ the main process, through
the preload bridge, to do one of a few specific things like "open file" or
"save file". VS Code and Slack use the same design, and we'll build it in M3.

**Python comparison:** the main process is like a backend server; the renderer
is a frontend that can only call a handful of endpoints you defined.

**Alternatives**

| Option              | Notes                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Tauri**           | Rust backend; uses the OS's own web view. Much smaller apps (~5 MB vs 100+ MB), but you'd need to learn Rust |
| **Native toolkits** | Swift (Mac only), C#/WPF (Windows only), Qt (C++/Python, cross-platform)                                     |
| **Flutter**         | Dart language, own UI system                                                                                 |

**Our choice: Electron.** It's all TypeScript, the most proven option, and has
the largest community.

---

## 6. electron-vite (the starter template)

Wiring Electron + Vite + React + TypeScript together by hand takes a lot of
configuration. **electron-vite** is a popular, maintained tool that does it for
you, with the main/preload/renderer folders already set up correctly.

**Alternatives**

| Option                     | Notes                                                               |
| -------------------------- | ------------------------------------------------------------------- |
| **Electron Forge**         | Official Electron tooling; great at packaging, more setup for React |
| electron-react-boilerplate | Heavier and older                                                   |
| By hand                    | Good for learning, slow and error-prone                             |

---

## 7. Code-quality tools (M1)

| Tool                          | What it does                                          | Python equivalent      |
| ----------------------------- | ----------------------------------------------------- | ---------------------- |
| **ESLint**                    | Finds bugs and bad patterns (a "linter")              | ruff / flake8 / pylint |
| **Prettier**                  | Formats code automatically so all code looks the same | black                  |
| **tsc** (TypeScript compiler) | Checks types                                          | mypy                   |

**Why this matters for open source:** with thousands of contributors, nobody
should spend review time on formatting. These tools enforce the rules
automatically, so reviewers can focus on logic.

**Alternative:** **Biome**, a newer, very fast single tool that does linting and
formatting together. ESLint + Prettier is still the most common setup.

---

## 8. Testing (M5)

| Tool                      | What it does                                                                                     | Alternative           |
| ------------------------- | ------------------------------------------------------------------------------------------------ | --------------------- |
| **Vitest**                | Runs tests; works natively with Vite (like pytest)                                               | Jest (older standard) |
| **React Testing Library** | Tests components the way a user would use them ("type in the box, check that the count updates") | Enzyme (outdated)     |
| **Playwright** (later)    | End-to-end tests that drive the real app                                                         | Cypress, WebdriverIO  |

---

## 9. Git workflow and CI (M6)

The standard open-source workflow:

1. Never commit directly to `main`.
2. Each change goes on its own **branch**, e.g. `feat/status-bar`.
3. Open a **pull request (PR)** on GitHub so others can review it.
4. **CI** (continuous integration): **GitHub Actions** automatically runs lint,
   type-check and tests on every PR. A red ❌ blocks the merge.
5. Merge the PR into `main`.

**Commit messages** follow
[Conventional Commits](https://www.conventionalcommits.org/):

| Prefix      | Use for                          | Example                              |
| ----------- | -------------------------------- | ------------------------------------ |
| `feat:`     | New feature                      | `feat: add status bar`               |
| `fix:`      | Bug fix                          | `fix: crash on empty file`           |
| `chore:`    | Tooling, setup                   | `chore: add eslint`                  |
| `docs:`     | Documentation                    | `docs: update readme`                |
| `test:`     | Tests                            | `test: add word count tests`         |
| `refactor:` | Code change, no behaviour change | `refactor: extract useDocument hook` |

Tools can generate changelogs and version numbers automatically from these
prefixes.

---

## Summary

| Layer                | Our choice                                  | Main alternatives      |
| -------------------- | ------------------------------------------- | ---------------------- |
| Language             | TypeScript                                  | JavaScript             |
| Runtime and packages | Node + npm                                  | pnpm, Yarn, Bun        |
| UI                   | React                                       | Vue, Svelte, Angular   |
| Build                | Vite                                        | Webpack                |
| Desktop              | Electron                                    | Tauri, Flutter, native |
| Template             | electron-vite                               | Electron Forge         |
| Code quality         | ESLint + Prettier + tsc                     | Biome                  |
| Tests                | Vitest + React Testing Library + Playwright | Jest, Cypress          |
| CI                   | GitHub Actions                              | GitLab CI, CircleCI    |

---

**Next lesson:** Lesson 2 — Scaffolding the project and a file-by-file tour.
