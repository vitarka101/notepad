# Notepad

Cross-platform desktop notepad: Electron + React + TypeScript, built with electron-vite.
Milestones are in `docs/ROADMAP.md`.

## Commands

- `npm run dev`: dev server + app. Renderer hot-reloads; restart after main-process changes
- `npm run build`: compile to `out/`
- `npm run typecheck` / `npm run lint` / `npm run format:check`
- `npm run format`: apply Prettier

## Layout

- `src/main/`: main process (Node): windows, menus, file system. Type-checked by `tsconfig.node.json`
- `src/renderer/src/`: React UI, a sandboxed web page with no Node access. Type-checked by
  `tsconfig.web.json`. One component per file (PascalCase, named exports), styles in a
  sibling `*.module.css`. State lives in the closest common parent and is passed down as props.
- `src/preload/`: (M3) minimal typed API exposed with `contextBridge`
- `src/shared/`: code used by both processes
- `docs/lessons/`: course notes for the maintainer, not app code

## Rules

- Before calling a change done, run `typecheck`, `lint` and `format:check`. All must pass.
- Security: never enable `nodeIntegration` or disable `contextIsolation`/`sandbox`. The renderer
  reaches the system only through the preload API. Keep the Content-Security-Policy: scripts
  must stay `'self'` only; `'unsafe-inline'` is allowed for styles only (Vite dev needs it).
- Ask before adding a dependency, and check its `peerDependencies` first. TypeScript is pinned
  to `~6.0` until typescript-eslint supports 7.
- Keep code minimal; match the existing style.
- Git: one branch and PR per change, Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).
  Squash-merge into `main`. Never delete branches, local or remote; they are kept as history.
