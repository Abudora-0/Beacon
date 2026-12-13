<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="96" alt="Beacon icon" />

# Beacon

**Run all your local projects from one Windows app.**
Beacon finds your dev servers, starts them with the right package manager, and shows their ports and output.

[![Latest release](https://img.shields.io/github/v/release/Abudora-0/beacon?label=download&color=005fb8)](https://github.com/Abudora-0/beacon/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-005fb8.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows-005fb8.svg)](#)
[![Built with Tauri](https://img.shields.io/badge/Built%20with-Tauri%202-005fb8.svg)](https://tauri.app)

<img src=".github/screenshot.png" width="900" alt="Beacon showing three running projects and the output of one of them" />

</div>

## What it does

**Finds your projects**

- Scans the folders you choose for Node projects and plain HTML/CSS/JS sites, skipping `node_modules`, `dist`, `build`, `target` and dotfolders
- Lists the packages inside a monorepo individually
- Picks npm, pnpm, yarn or bun from `packageManager` or the lockfile
- Shows each project's own favicon when it has one

**Runs them**

- Start, stop and restart with one click, or start your pinned projects together (also from the tray)
- Choose which `package.json` script to run
- Set the port a project should use, passed as `PORT` and as `--port` for tools that need the flag
- Serves static sites with a built-in local server
- Installs missing dependencies with the project's package manager
- Shows which program holds a busy port and can end it for you

**Shows what is happening**

- Live output with search and copy, kept after a crash
- Port, uptime, CPU and memory per project, measured over its whole process tree
- Live previews of running sites
- Notifications when a project crashes or its port is taken

**Stays out of the way**

- Closing the window keeps servers running in the tray
- Can start with Windows and run your pinned projects
- Opens a terminal or VS Code in any project folder
- `Ctrl+K` jumps to any project or command
- Light and dark themes that follow Windows
- Checks for and installs updates from Settings

## Tech stack

| Layer | Stack |
|---|---|
| Shell | [Tauri 2](https://tauri.app) (Rust) |
| UI | React 19, TypeScript, Vite |
| Process management | Native Rust process spawning |
| Styling | Plain CSS with light and dark tokens |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 20.19+ or 22.12+
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- Windows

### Run in development

```bash
npm install
npm run tauri dev
```

### Build a production installer

```bash
npm run tauri build
```

The NSIS installer will be at `src-tauri/target/release/bundle/nsis/`.

### Change the icon

Edit `logo.svg` (and `logo-small.svg`, used below 48px), then run:

```bash
node scripts/make-icon.mjs
```

## Project structure

```
beacon/
├── src/               React frontend
├── src-tauri/         Rust backend: scanning, processes, tray, static server
├── landing/           Website
└── .github/           README assets and CI release workflow
```

## Releases

Every push of a `v*` tag builds a signed update package and installer via GitHub Actions and publishes it as a draft release (see [`.github/workflows/release.yml`](.github/workflows/release.yml)). See [CHANGELOG.md](CHANGELOG.md) for version history.

## License

MIT. See [LICENSE](LICENSE).
