# Notepad

Cross-platform desktop notepad: Electron + TypeScript, built with electron-vite. React is added in M2.
Milestones are in `docs/ROADMAP.md`.

## Commands

- `npm run dev`: dev server + app. Renderer hot-reloads; restart after main-process changes
- `npm run build`: compile to `out/`
- `npm run typecheck` / `npm run lint` / `npm run format:check`
- `npm run format`: apply Prettier

## Layout

- `src/main/`: main process (Node): windows, menus, file system
- `src/renderer/`: UI, a sandboxed web page with no Node access
- `src/preload/`: (M3) minimal typed API exposed with `contextBridge`
- `src/shared/`: code used by both processes
- `docs/lessons/`: course notes for the maintainer, not app code

## Rules

- Before calling a change done, run `typecheck`, `lint` and `format:check`. All must pass.
- Security: never enable `nodeIntegration` or disable `contextIsolation`/`sandbox`. The renderer
  reaches the system only through the preload API. Keep the Content-Security-Policy.
- Ask before adding a dependency, and check its `peerDependencies` first. TypeScript is pinned
  to `~6.0` until typescript-eslint supports 7.
- Keep code minimal; match the existing style.
- Git: one branch and PR per change, Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).
  Squash-merge into `main`. Never delete branches, local or remote; they are kept as history.
