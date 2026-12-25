# Roadmap

A cross-platform desktop notepad built with **Electron + React + TypeScript**.

The project is built in small milestones. Each milestone is developed on its own
branch, merged through a pull request, and must pass lint, type-check and tests.

## Milestones

### M0 — Scaffold

- [x] Set up Electron + electron-vite + TypeScript by hand, one file at a time
- [x] Understand the main / preload / renderer process model
- [x] App launches with `npm run dev`

### M1 — Project hygiene

- [x] `.gitignore`
- [x] Strict TypeScript + `typecheck` script
- [x] ESLint + Prettier with `lint` and `format` scripts
- [x] `CLAUDE.md` and an updated `README.md`
- [x] MIT `LICENSE` file and `engines` field

### M2 — Basic editor UI

- [x] Add React; split tsconfig for main vs renderer
- [x] `App`, `Editor` and `StatusBar` components
- [x] Controlled text area with React state
- [x] Line and character count in the status bar
- [x] Full-window layout with CSS Modules; follows OS light/dark mode

### M2.5 — Appearance

- [x] Opacity slider (top-right) that fades the whole window (macOS and Windows)
- [x] Preload script + first IPC message (renderer → main)
- [x] Native app menu that keeps the standard menus
- [x] View → Background Color… opening the system color palette
- [x] View → Float on Top (always on top, Cmd+Shift+T), on by default
- [x] Show Over Full-Screen Apps (macOS, off by default) + right-click menu with all View items
- [ ] Remember appearance settings between launches (after M3)

### M2.7 — Images

- [x] Rich-text editor (Tiptap) with the official Yjs binding
- [x] Paste or drop images, shrunk to WebP; drag a corner to resize
- [x] Images and sizes sync live while sharing

### M3 — Open and save files

- [ ] Native open/save dialogs in the main process
- [ ] Typed, minimal API exposed through the preload script (`contextBridge`)
- [ ] Secure defaults: `contextIsolation`, no `nodeIntegration`, sandbox

### M4 — Real notepad behaviour

- [ ] Unsaved-changes indicator in the window title
- [ ] Prompt before discarding unsaved changes
- [ ] Native File menu with keyboard shortcuts (New / Open / Save / Save As)
- [ ] Document logic extracted into a `useDocument` hook

### M5 — Testing

- [ ] Vitest + React Testing Library
- [ ] Unit tests for pure logic and components (fix: emoji count as 2 characters)
- [ ] `npm test` script

### M6 — Continuous integration

- [ ] GitHub Actions workflow running lint, type-check and tests on every push and PR

## Future ideas

- Packaged installers (electron-builder): `.dmg`, `.exe`, `.AppImage`
- Dark mode
- Autosave
- Recent files
- Tabs
- Find and replace
- Markdown preview
- Persistent settings
- End-to-end tests with Playwright
