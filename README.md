# Notepad

A simple, cross-platform desktop notepad for macOS, Windows and Linux, built with Electron, React and
TypeScript.

> **Status:** early development (v0.1). See the [roadmap](docs/ROADMAP.md) for what's done and
> what's next.

## Features

- Rich-text note with pasted or dropped images you can resize
- Window opacity, background color, Float on Top, and Show Over Full-Screen Apps (macOS)
- Freeze button: the note stays visible but clicks pass through to the window underneath
- Live sharing on your Wi-Fi: friends join from a browser or from the app

## Coming next

- **People count:** "2 people editing" in the status bar while sharing
- **Share over the internet:** a free Cloudflare tunnel, so friends outside your Wi-Fi can join
- **Installer:** a `.dmg` so friends can install the app without the source code
- **Open and save files:** keep notes (and their images) on disk

See the [roadmap](docs/ROADMAP.md) for the full plan.

## Getting started

**Requirements:** [Node.js](https://nodejs.org) 22.13+ or 24+, and Git.

```bash
git clone https://github.com/vitarka101/notepad.git
cd notepad
npm install
npm run dev
```

## Scripts

| Command                | Description                                    |
| ---------------------- | ---------------------------------------------- |
| `npm run dev`          | Start the app in development mode (hot reload) |
| `npm run build`        | Build the app into `out/`                      |
| `npm start`            | Run the built app                              |
| `npm run typecheck`    | Check TypeScript types                         |
| `npm run lint`         | Lint with ESLint                               |
| `npm run format`       | Format with Prettier                           |
| `npm run format:check` | Check formatting without changing files        |

## Project structure

```
src/
├── main/       # Electron main process: windows, menus, file system
└── renderer/   # React UI shown in the window (components in renderer/src/)
docs/
├── ROADMAP.md  # milestones
└── lessons/    # step-by-step notes on how this project was built
```

## Contributing

1. Create a branch: `git checkout -b feat/my-change`
2. Make your change and make sure `npm run typecheck`, `npm run lint` and
   `npm run format:check` pass.
3. Commit using [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`,
   `docs:`, ...).
4. Open a pull request against `main`.

## License

[MIT](LICENSE)
