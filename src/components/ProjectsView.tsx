import { memo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { formatMemory, isRunning, projectUrl } from "../format";
import type { ProjectState } from "../types";
import type { Projects } from "../useProjects";
import { Icon } from "./Icon";
import { ProjectIcon } from "./ProjectIcon";

// Each live preview is a whole page in memory, so only the first few get one.
const MAX_PREVIEWS = 4;

const FILTERS = {
  all: { label: "All", match: () => true },
  pinned: { label: "Pinned", match: (_: ProjectState, pinned: boolean) => pinned },
  web: { label: "Web apps", match: (p: ProjectState) => p.info.kind === "npm" },
  static: { label: "Static sites", match: (p: ProjectState) => p.info.kind === "static" },
};

type Filter = keyof typeof FILTERS;

const FAILURES = {
  port_conflict: "Stopped: port already in use",
  crashed: "Stopped: exited unexpectedly",
  install_failed: "Installing dependencies failed",
};

interface Props {
  projects: Projects;
  selected: string | null;
  onSelect: (path: string) => void;
  showPreviews: boolean;
}

export function ProjectsView({ projects, selected, onSelect, showPreviews }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const { list, pinned } = projects;

  const sorted = list
    .filter((p) => FILTERS[filter].match(p, pinned.includes(p.info.path)))
    .sort(
      (a, b) =>
        Number(pinned.includes(b.info.path)) - Number(pinned.includes(a.info.path)) ||
        a.info.name.localeCompare(b.info.name)
    );
  const running = sorted.filter(isRunning);
  const stopped = sorted.filter((p) => !isRunning(p));

  const row = (p: ProjectState) => (
    <ProjectRow
      key={p.info.path}
      p={p}
      projects={projects}
      selected={selected === p.info.path}
      pinned={pinned.includes(p.info.path)}
      onSelect={onSelect}
    />
  );

  return (
    <div className="project-list">
      <div className="filters" role="group" aria-label="Filter projects">
        {(Object.keys(FILTERS) as Filter[]).map((id) => (
          <button
            key={id}
            className={`filter ${filter === id ? "active" : ""}`}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {FILTERS[id].label}
            <span>{list.filter((p) => FILTERS[id].match(p, pinned.includes(p.info.path))).length}</span>
          </button>
        ))}
      </div>

      {running.length > 0 && (
        <section>
          <h2>Running ({running.length})</h2>
          {showPreviews ? (
            <div className="preview-grid">
              {running.map((p, i) => (
                <PreviewCard
                  key={p.info.path}
                  p={p}
                  live={i < MAX_PREVIEWS}
                  selected={selected === p.info.path}
                  onSelect={onSelect}
                  onStop={projects.stop}
                />
              ))}
            </div>
          ) : (
            running.map(row)
          )}
        </section>
      )}

      {stopped.length > 0 && (
        <section>
          <h2>Not running ({stopped.length})</h2>
          {stopped.map(row)}
        </section>
      )}

      {sorted.length === 0 && (
        <p className="empty">
          {list.length === 0
            ? projects.scanning
              ? "Scanning your folders..."
              : "No projects found. Beacon looks for a package.json or an index.html."
            : "No projects match this filter."}
        </p>
      )}
    </div>
  );
}

interface RowProps {
  p: ProjectState;
  projects: Projects;
  selected: boolean;
  pinned: boolean;
  onSelect: (path: string) => void;
}

function ProjectRow({ p, projects, selected, pinned, onSelect }: RowProps) {
  const { path, name, framework, kind, is_self } = p.info;
  const script = projects.scriptFor(p);
  const detail = is_self
    ? "This is Beacon's own source folder"
    : p.status === "installing"
      ? "Installing dependencies..."
      : p.failure
        ? FAILURES[p.failure]
        : p.info.needs_install
          ? "Dependencies not installed"
          : kind === "static"
            ? "Static site"
            : script
              ? `${framework}, ${p.info.package_manager} run ${script}`
              : `${framework}, no dev script`;
  const offerInstall = p.info.needs_install && !is_self && !isRunning(p);

  return (
    <div className={`row ${selected ? "selected" : ""}`} onClick={() => onSelect(path)}>
      <ProjectIcon p={p} />
      <button className="row-name" title={path}>
        <span>{name}</span>
        <small className={p.failure ? "bad" : offerInstall ? "warn" : ""}>{detail}</small>
      </button>
      {p.port ? (
        <button
          className="link row-port"
          onClick={(e) => {
            e.stopPropagation();
            openUrl(projectUrl(p.port!)).catch(() => {});
          }}
        >
          :{p.port}
        </button>
      ) : (
        <span className="row-port">{p.status === "starting" ? "starting" : ""}</span>
      )}
      <span className="row-memory">{p.memMb != null ? formatMemory(p.memMb) : ""}</span>
      <span className={`status-dot ${p.status}`} aria-label={p.status} role="img" />
      <button
        className={`icon-btn pin ${pinned ? "on" : ""}`}
        aria-label={pinned ? `Unpin ${name}` : `Pin ${name}`}
        aria-pressed={pinned}
        onClick={(e) => {
          e.stopPropagation();
          projects.togglePin(path);
        }}
      >
        <Icon name="pin" size={14} />
      </button>
      <button
        className="btn row-action"
        disabled={!isRunning(p) && !offerInstall && !projects.canStart(p)}
        onClick={(e) => {
          e.stopPropagation();
          if (isRunning(p)) projects.stop(path);
          else if (offerInstall) projects.install(path);
          else projects.start(path);
        }}
      >
        {isRunning(p) ? "Stop" : offerInstall ? "Install" : "Start"}
      </button>
    </div>
  );
}

interface CardProps {
  p: ProjectState;
  live: boolean;
  selected: boolean;
  onSelect: (path: string) => void;
  onStop: (path: string) => void;
}

const PreviewCard = memo(function PreviewCard({ p, live, selected, onSelect, onStop }: CardProps) {
  const url = p.port ? projectUrl(p.port) : null;
  return (
    <div className={`preview-card ${selected ? "selected" : ""}`} onClick={() => onSelect(p.info.path)}>
      <div className="preview-thumb">
        {url && live ? (
          <iframe
            src={url}
            title={`${p.info.name} preview`}
            tabIndex={-1}
            scrolling="no"
            sandbox="allow-scripts allow-same-origin"
          />
        ) : (
          <span>
            {p.status === "installing"
              ? "Installing dependencies..."
              : url
                ? "Select to preview"
                : "Waiting for a port..."}
          </span>
        )}
      </div>
      <div className="preview-card-foot">
        <button className="row-name">
          <span>{p.info.name}</span>
          <small>{p.port ? `localhost:${p.port}` : p.status}</small>
        </button>
        {url && (
          <button
            className="icon-btn"
            aria-label={`Open ${p.info.name} in browser`}
            title="Open in browser"
            onClick={(e) => {
              e.stopPropagation();
              openUrl(url).catch(() => {});
            }}
          >
            <Icon name="external" size={14} />
          </button>
        )}
        <button
          className="icon-btn"
          aria-label={`Stop ${p.info.name}`}
          title="Stop"
          onClick={(e) => {
            e.stopPropagation();
            onStop(p.info.path);
          }}
        >
          <Icon name="stop" size={14} />
        </button>
      </div>
    </div>
  );
});
