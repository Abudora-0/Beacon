import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { CommandPalette, ConfirmDialog, type Command } from "./components/Dialogs";
import { Icon, Logo } from "./components/Icon";
import { LogsView } from "./components/LogsView";
import { PortsView } from "./components/PortsView";
import { ProjectDetail } from "./components/ProjectDetail";
import { ProjectsView } from "./components/ProjectsView";
import { SettingsView } from "./components/SettingsView";
import { Sidebar, VIEWS, type View } from "./components/Sidebar";
import { isRunning } from "./format";
import { useStored } from "./storage";
import { useProjects } from "./useProjects";
import { useTheme } from "./useTheme";
import { useUpdater } from "./useUpdater";
import "./App.css";

async function pickFolder(title: string): Promise<string | null> {
  const picked = await openDialog({ directory: true, title });
  return typeof picked === "string" ? picked : null;
}

function App() {
  const projects = useProjects();
  const updater = useUpdater(projects.stopAll);
  const { preference, setPreference, theme } = useTheme();
  const [showPreviews, setShowPreviews] = useStored("beacon-previews", true);
  const [startPinned, setStartPinned] = useStored("beacon-start-pinned", false);
  const [view, setView] = useState<View>("projects");
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmStart, setConfirmStart] = useState<string[] | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const { list, pinned } = projects;
  const running = list.filter(isRunning);
  const startable = list.filter(projects.canStart).map((p) => p.info.path);
  const startablePinned = startable.filter((path) => pinned.includes(path));
  const active = selected ? projects.projects[selected] : undefined;

  const startMany = useCallback(
    (paths: string[]) => paths.forEach((path) => projects.start(path)),
    [projects.start]
  );

  /** Pinned projects start straight away; starting everything asks first. */
  function startPreferred() {
    if (pinned.length > 0) startMany(startablePinned);
    else if (startable.length > 0) setConfirmStart(startable);
  }

  const launched = useRef(false);
  useEffect(() => {
    if (!projects.loaded || launched.current) return;
    launched.current = true;
    if (startPinned) startMany(startablePinned);
  });

  const trayStart = useRef(startPreferred);
  trayStart.current = startPreferred;
  useEffect(() => {
    const off = listen("tray-start", () => {
      const window = getCurrentWindow();
      window.show().then(() => window.setFocus()).catch(() => {});
      trayStart.current();
    });
    return () => {
      off.then((f) => f()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Drives the uptime counter, only while there is one to drive.
  const ticking = running.length > 0;
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ticking]);

  async function addFolder() {
    const folder = await pickFolder("Choose a projects folder");
    if (folder) projects.addRoot(folder);
  }

  async function excludeFolder() {
    const folder = await pickFolder("Choose a folder to skip when scanning");
    if (folder) projects.addExcluded(folder);
  }

  function select(path: string) {
    setSelected(path);
    setView("projects");
  }

  const commands: Command[] = [
    ...(startablePinned.length > 0
      ? [{ label: "Start pinned projects", run: () => startMany(startablePinned) }]
      : []),
    { label: "Start all projects", run: () => setConfirmStart(startable) },
    { label: "Stop all projects", run: projects.stopAll },
    { label: "Rescan folders", run: projects.scan },
    { label: "Add folder", run: addFolder },
    { label: "Switch theme", run: () => setPreference(theme === "dark" ? "light" : "dark") },
    ...(Object.keys(VIEWS) as View[]).map((id) => ({
      label: `Go to ${VIEWS[id].label}`,
      run: () => setView(id),
    })),
    ...list.map((p) => ({
      label: p.info.name,
      // Searchable, so typing a framework name lists those projects.
      hint: `${p.info.framework}, ${p.info.path}`,
      run: () => select(p.info.path),
    })),
  ];

  const empty = projects.roots.length === 0 && running.length === 0;

  return (
    <div className="app">
      <Sidebar
        view={view}
        onView={setView}
        runningCount={running.length}
        roots={projects.roots}
        onAddFolder={addFolder}
        onError={projects.setError}
      />

      <main>
        <header className="command-bar">
          <h1>{VIEWS[view].label}</h1>
          <button className="search-trigger" onClick={() => setPaletteOpen(true)}>
            <Icon name="search" size={14} />
            <span>Search projects and commands</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="command-actions">
            <button
              className="icon-btn"
              onClick={() => setPreference(theme === "dark" ? "light" : "dark")}
              aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>
            <button
              className="icon-btn"
              onClick={projects.scan}
              disabled={projects.scanning}
              aria-label="Rescan folders"
              title="Rescan folders"
            >
              <Icon name="refresh" />
            </button>
            <button className="btn" onClick={projects.stopAll} disabled={running.length === 0}>
              Stop all
            </button>
            <button
              className="btn primary"
              onClick={startPreferred}
              disabled={(pinned.length > 0 ? startablePinned : startable).length === 0}
            >
              {pinned.length > 0 ? "Start pinned" : "Start all"}
            </button>
          </div>
        </header>

        {projects.error && (
          <div className="error-bar" role="alert">
            <span>{projects.error}</span>
            <button className="icon-btn" onClick={() => projects.setError(null)} aria-label="Dismiss">
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        {view === "settings" ? (
          <SettingsView
            projects={projects}
            updater={updater}
            theme={preference}
            onTheme={setPreference}
            showPreviews={showPreviews}
            onShowPreviews={setShowPreviews}
            onAddFolder={addFolder}
            onExcludeFolder={excludeFolder}
            startPinned={startPinned}
            onStartPinned={setStartPinned}
          />
        ) : empty ? (
          <div className="welcome">
            <Logo size={56} />
            <h2>Choose where your projects live</h2>
            <p>Beacon scans the folder and lists every project it can run.</p>
            <button className="btn primary" onClick={addFolder}>
              <Icon name="folder" size={14} /> Choose folder
            </button>
          </div>
        ) : view === "logs" ? (
          <LogsView projects={projects} />
        ) : view === "ports" ? (
          <PortsView projects={projects} />
        ) : (
          <div className={`workspace ${active ? "has-detail" : ""} ${expanded ? "expanded" : ""}`}>
            <ProjectsView
              projects={projects}
              selected={selected}
              onSelect={setSelected}
              showPreviews={showPreviews}
            />
            {active && (
              <ProjectDetail
                key={active.info.path}
                p={active}
                projects={projects}
                now={now}
                expanded={expanded}
                onExpand={() => setExpanded((v) => !v)}
                onClose={() => {
                  setSelected(null);
                  setExpanded(false);
                }}
              />
            )}
          </div>
        )}
      </main>

      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}
      {confirmStart && confirmStart.length > 0 && (
        <ConfirmDialog
          title={`Start ${confirmStart.length} projects?`}
          message="Each one runs its own server. Pin the ones you use often to start only those."
          action="Start all"
          onConfirm={() => startMany(confirmStart)}
          onClose={() => setConfirmStart(null)}
        />
      )}
    </div>
  );
}

export default App;
