import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { formatMemory, formatUptime, isRunning, projectUrl } from "../format";
import type { ProjectState } from "../types";
import type { Projects } from "../useProjects";
import { Icon } from "./Icon";
import { LogPane } from "./LogPane";
import { PortConflict } from "./PortConflict";
import { PortStepper } from "./PortStepper";
import { ProjectIcon } from "./ProjectIcon";

type Tab = "output" | "preview" | "scripts";

interface Props {
  p: ProjectState;
  projects: Projects;
  now: number;
  expanded: boolean;
  onExpand: () => void;
  onClose: () => void;
}

export function ProjectDetail({ p, projects, now, expanded, onExpand, onClose }: Props) {
  const [tab, setTab] = useState<Tab>("output");
  const [previewKey, setPreviewKey] = useState(0);
  const { path, name, framework, kind } = p.info;
  const running = isRunning(p);
  const script = projects.scriptFor(p);
  const url = p.port ? projectUrl(p.port) : null;
  const pinned = projects.pinned.includes(path);
  const activeTab = tab === "scripts" && kind === "static" ? "output" : tab;

  // The built-in server runs inside Beacon, so it has no process to measure.
  const unmeasured = kind === "static" ? "In app" : "...";
  const installing = p.status === "installing";
  const stats = [
    ["Address", url ? `localhost:${p.port}` : running ? "Detecting..." : "Not running"],
    ["Uptime", running ? formatUptime(p.started_at, now) : "0s"],
    ["CPU", p.cpu != null ? `${p.cpu.toFixed(1)}%` : running ? unmeasured : "0%"],
    ["Memory", p.memMb != null ? formatMemory(p.memMb) : running ? unmeasured : "0 MB"],
  ];

  return (
    <section className="detail" aria-label={`${name} details`}>
      <header className="detail-head">
        <ProjectIcon p={p} size={36} />
        <div className="detail-title">
          <h2>{name}</h2>
          <small title={path}>
            {framework} in {path}
          </small>
        </div>
        <button
          className={`icon-btn ${pinned ? "pin-on" : ""}`}
          onClick={() => projects.togglePin(path)}
          aria-label={pinned ? `Unpin ${name}` : `Pin ${name}`}
          aria-pressed={pinned}
          title={pinned ? "Unpin" : "Pin"}
        >
          <Icon name="pin" />
        </button>
        <button className="icon-btn expand-btn" onClick={onExpand} aria-label={expanded ? "Collapse" : "Expand"}>
          <Icon name={expanded ? "collapse" : "expand"} />
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Close details">
          <Icon name="close" />
        </button>
      </header>

      {p.failure === "port_conflict" && (
        <PortConflict port={p.conflictPort} projects={projects} path={path} />
      )}

      {p.info.needs_install && !p.info.is_self && !running && (
        <div className="notice">
          <span>This project's dependencies aren't installed.</span>
          <button className="btn" onClick={() => projects.install(path)}>
            Run {p.info.package_manager} install
          </button>
        </div>
      )}

      <div className="detail-actions">
        {running ? (
          <>
            <button className="btn danger" onClick={() => projects.stop(path)}>
              <Icon name="stop" size={12} /> Stop
            </button>
            {!installing && (
              <button className="btn" onClick={() => projects.restart(path)}>
                <Icon name="restart" size={14} /> Restart
              </button>
            )}
          </>
        ) : (
          <button
            className="btn primary"
            disabled={!projects.canStart(p)}
            onClick={() => projects.start(path)}
          >
            <Icon name="play" size={12} /> Start
          </button>
        )}
        {url && (
          <button className="btn" onClick={() => openUrl(url).catch(() => {})}>
            <Icon name="external" size={14} /> Open
          </button>
        )}
        <button
          className="btn square"
          aria-label="Open in VS Code"
          title="Open in VS Code"
          onClick={() => invoke("open_in_editor", { path }).catch((e) => projects.setError(String(e)))}
        >
          <Icon name="code" size={14} />
        </button>
        <button
          className="btn square"
          aria-label="Open a terminal here"
          title="Open a terminal here"
          onClick={() => invoke("open_terminal", { path }).catch((e) => projects.setError(String(e)))}
        >
          <Icon name="logs" size={14} />
        </button>
        <button
          className="btn square"
          aria-label="Show in File Explorer"
          title="Show in File Explorer"
          onClick={() => revealItemInDir(path).catch((e) => projects.setError(String(e)))}
        >
          <Icon name="folder" size={14} />
        </button>
        <PortStepper
          value={projects.ports[path] ?? null}
          onChange={(port) => projects.setPort(path, port)}
        />
      </div>

      <dl className="stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd title={value}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="tabs" role="tablist">
        {(["output", "preview", "scripts"] as const)
          .filter((id) => id !== "scripts" || kind === "npm")
          .map((id) => (
            <button
              key={id}
              role="tab"
              aria-selected={activeTab === id}
              className={`tab ${activeTab === id ? "active" : ""}`}
              onClick={() => setTab(id)}
            >
              {id[0].toUpperCase() + id.slice(1)}
            </button>
          ))}
        {activeTab === "preview" && url && (
          <button className="icon-btn tabs-end" onClick={() => setPreviewKey((k) => k + 1)} aria-label="Reload preview">
            <Icon name="refresh" size={14} />
          </button>
        )}
      </div>

      {activeTab === "output" && (
        <LogPane
          lines={p.logs}
          placeholder={running ? "Waiting for output..." : "Press Start to see output here."}
          onClear={() => projects.clearLogs(path)}
        />
      )}

      {activeTab === "preview" &&
        (url ? (
          <iframe
            key={previewKey}
            className="preview-frame"
            src={url}
            title={`${name} preview`}
            // Keeps a project's page from navigating Beacon's own window.
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals"
          />
        ) : (
          <p className="empty">Start the project to preview it here.</p>
        ))}

      {activeTab === "scripts" && (
        <div className="scripts">
          {Object.keys(p.info.scripts).length === 0 && (
            <p className="empty">This package.json has no scripts.</p>
          )}
          {Object.entries(p.info.scripts).map(([id, command]) => (
            <label key={id} className={`script ${script === id ? "active" : ""}`}>
              <input
                type="radio"
                name="script"
                checked={script === id}
                onChange={() => projects.setScript(path, id)}
              />
              <span>
                {id}
                <code>{command}</code>
              </span>
            </label>
          ))}
          <p className="hint">Start runs the selected script with {p.info.package_manager}.</p>
        </div>
      )}
    </section>
  );
}
