<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="96" alt="Beacon icon" />

# Beacon

**Run all your local projects from one Windows app.**
Beacon finds your dev servers, starts them with the right package manager, and shows their ports and output.

[![Latest release](https://img.shields.io/github/v/release/Abudora-0/beacon?label=download&color=005fb8)](https://github.com/Abudora-0/beacon/releases/latest)
[![License: PolyForm Noncommercial](https://img.shields.io/badge/License-PolyForm%20Noncommercial-005fb8.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows-005fb8.svg)](#)
[![Built with Tauri](https://img.shields.io/badge/Built%20with-Tauri%202-005fb8.svg)](https://tauri.app)
[![React 19](https://img.shields.io/badge/React-19-005fb8.svg?logo=react&logoColor=white)](https://react.dev)

[Website](https://beacondev.vercel.app) | [Download for Windows](https://beacondev.vercel.app/download) | [Docs](https://beacondev.vercel.app/docs) | [Report a bug](https://github.com/Abudora-0/beacon/issues)

<img src=".github/screenshot.png" width="900" alt="Beacon showing three running projects and the output of one of them" />

</div>

<p align="center">
  <b>English</b> |
  <a href="docs/i18n/README.ur.md">اردو</a> |
  <a href="docs/i18n/README.hi.md">हिन्दी</a> |
  <a href="docs/i18n/README.es.md">Español</a> |
  <a href="docs/i18n/README.zh-CN.md">简体中文</a> |
  <a href="docs/i18n/README.ar.md">العربية</a> |
  <a href="docs/i18n/README.fr.md">Français</a> |
  <a href="docs/i18n/README.pt-BR.md">Português</a>
</p>

## What it does

### Finding projects

- Scans the folders you choose for Node projects and plain HTML/CSS/JS sites, skipping `node_modules`, `dist`, `build`, `target` and dotfolders
- Lists the packages inside a monorepo individually
- Picks npm, pnpm, yarn or bun from `packageManager` or the lockfile
- Shows each project's own favicon when it has one

### Running them

- Start, stop and restart with one click, or start your pinned projects together (also from the tray)
- Choose which `package.json` script to run
- Set the port a project should use, passed as `PORT` and as `--port` for tools that need the flag
- Serves static sites with a built-in local server
- Installs missing dependencies with the project's package manager
- Shows which program holds a busy port and can end it for you

### Watching them

- Live output with search and copy, kept after a crash
- Port, uptime, CPU and memory per project, measured over its whole process tree
- Live previews of running sites
- Notifications when a project crashes or its port is taken

### Tray, shortcuts and updates

- Closing the window keeps servers running in the tray
- Can start with Windows and run your pinned projects
- Opens a terminal or VS Code in any project folder
- `Ctrl+K` jumps to any project or command
- Light and dark themes that follow Windows
- Checks for and installs updates from Settings

## How it works

<p align="center">
  <img src=".github/how-it-works.svg" alt="Beacon scans your folders, picks the right package manager, starts the dev server, reads its port and later stops every process it started.">
</p>

1. Beacon walks the folders you chose, up to five levels deep, and lists every folder with a `package.json` or a plain HTML page.
2. For a Node project it reads `packageManager` or the lockfile to pick npm, pnpm, yarn or bun, and reads the scripts you can run.
3. Start runs the script as a hidden child process. If you set a port, Beacon passes it as `PORT`, and as `--port` for tools that need the flag. Plain HTML sites are served by a small server inside Beacon.
4. It reads the output for the address the server prints, which is how it knows the real port. CPU and memory are added up over the whole process tree.
5. Stop ends that whole tree, so no stray `node` process keeps the port busy.

## Install

[Download the installer](https://beacondev.vercel.app/download) (3.5 MB) or the [MSI package](https://beacondev.vercel.app/download/msi) and open it. It is not code signed, so SmartScreen may stop it the first time: choose More info, then Run anyway. Node projects also need Node.js and the package manager they use.

## Tech stack

| Layer | Stack |
|---|---|
| Shell | [Tauri 2](https://tauri.app) (Rust) |
| UI | React 19, TypeScript, Vite |
| Process management | Native Rust process spawning |
| Styling | Plain CSS with light and dark tokens |

## Build from source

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

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to send one, and the [code of conduct](CODE_OF_CONDUCT.md) applies to everyone taking part. Please report security problems the way [SECURITY.md](SECURITY.md) describes.

## License

[PolyForm Noncommercial License 1.0.0](LICENSE). You can use, change and share it for free for noncommercial purposes. Selling it or using it commercially is not allowed.
