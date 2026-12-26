# Changelog

All notable changes to Beacon are documented here.

## [1.4.1] - 2026-12-26

### Changed
- Scrollbars are hidden throughout the app; scrolling works as before
- Heavy output no longer slows the window down
- Lighter website palette and a new port demo

### Fixed
- "Stop all" could freeze the window for a moment
- The built-in static server kept waking while idle, and relative links broke on folder addresses typed without a trailing slash
- A database address in the output could be taken for the server's port
- A static site with pages in subfolders was listed as only those pages

## [1.4.0] - 2026-12-13

### Added
- New interface with light and dark themes, a details pane, live previews of running projects, a Ports view and a `Ctrl+K` command palette
- Choose which `package.json` script a project runs
- Packages inside monorepos are listed individually
- Search, copy and clear in project output
- Install a project's missing dependencies from Beacon
- When a port is taken, see which program holds it and end it
- Open a terminal in any project folder
- Start with Windows, and start pinned projects when Beacon opens
- New app icon, website and branded installer

### Changed
- "Start all" asks first; with pinned projects the main button starts only those, as does the tray menu
- Port override also passes `--port` to Vite, Next.js, Astro and similar tools that ignore `PORT`
- Ports are also detected from messages such as "listening on port 5000"

### Fixed
- Beacon could start its own source folder
- CPU and memory measured only the shell wrapper, not the dev server
- The app could freeze while a project exited, and output stopped at the first line that wasn't UTF-8
- The static file server could serve files outside the project folder, and could cut off large files
- Removing a folder hid servers that were still running from it
- Updating could leave project servers running with no window to stop them
- "Open in VS Code" failed silently when VS Code wasn't on the PATH

## [1.3.0] - 2026-09-14

### Added
- Port override: start any project on a specific port instead of its default, from a field in the project detail panel — also surfaced automatically as a retry prompt when a project exits because its port was already taken

### Changed
- Projects that share a generic subfolder name (e.g. sibling `frontend`/`backend` folders) are now disambiguated with their wrapper folder's name instead of showing the same generic name on every card
- Unmodified default framework favicons (Vite, CRA, Next.js) are now recognized and replaced with a colored initial-letter avatar, instead of showing the same stock logo on every uncustomized project
- A detected dev-server port is now verified to actually accept a connection before being shown as ready, cutting down on premature "refused to connect" errors

### Fixed
- A project could be silently auto-restarted much later if a Restart's stop call failed and left its pending-restart flag stuck
- The "Active Ports" stat card was plotting the same sparkline data as "Running Now" instead of its own history

## [1.2.1] - 2026-07-23

### Added
- Automatic update checking and installation from Settings, backed by a signed updater feed published with each GitHub release
- CI-driven releases: pushing a `v*` tag now builds, signs, and publishes the installer automatically via GitHub Actions

## [1.2.0] - 2026-07-15

Initial public release.

### Added
- Auto-discovery of Node/npm and static HTML/CSS/JS projects, with `node_modules`/`dist`/`build`/`target`/dotfolder exclusion
- Framework detection (Next.js, Vite/React, Express, and more)
- Package-manager detection (npm/pnpm/yarn/bun) via `packageManager` field or lockfile
- One-click start/stop/restart with live log streaming and port auto-detection
- Favicon resolution, including inline `data:` URIs and Vite/CRA `public/` assets
- Built-in static file server for no-build-step HTML/CSS/JS projects
- Live CPU/memory stats per running project (scoped process refresh, not full-system scans)
- System tray integration with single-instance handling and crash/port-conflict notifications
- Pin, search, and filter projects; excludable folders
- Settings page with notification status and in-app update checks
- Keyboard-accessible dark UI with a consistent design system (spacing/radius/type tokens)
- In-app update checking via the Tauri updater plugin
