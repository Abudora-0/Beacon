import { invoke } from "@tauri-apps/api/core";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { Icon, Logo, type IconName } from "./Icon";

export type View = "projects" | "logs" | "ports" | "settings";

export const VIEWS: Record<View, { label: string; icon: IconName }> = {
  projects: { label: "Projects", icon: "projects" },
  logs: { label: "Logs", icon: "logs" },
  ports: { label: "Ports", icon: "ports" },
  settings: { label: "Settings", icon: "settings" },
};

interface Props {
  view: View;
  onView: (view: View) => void;
  runningCount: number;
  roots: string[];
  onAddFolder: () => void;
  onError: (message: string) => void;
}

export function Sidebar({ view, onView, runningCount, roots, onAddFolder, onError }: Props) {
  const item = (id: View) => (
    <button
      className={`nav-item ${view === id ? "active" : ""}`}
      aria-current={view === id ? "page" : undefined}
      onClick={() => onView(id)}
    >
      <Icon name={VIEWS[id].icon} />
      <span>{VIEWS[id].label}</span>
      {id === "ports" && runningCount > 0 && <span className="nav-count">{runningCount}</span>}
    </button>
  );

  return (
    <aside className="sidebar">
      <div className="brand">
        <Logo size={36} />
        <span>Beacon</span>
      </div>
      <nav>
        {item("projects")}
        {item("logs")}
        {item("ports")}
      </nav>
      <div className="nav-heading">Folders</div>
      <div className="nav-folders">
        {roots.map((root) => (
          <button
            key={root}
            className="nav-item"
            title={root}
            onClick={() => revealItemInDir(root).catch((e) => onError(String(e)))}
          >
            <Icon name="folder" />
            <span>{root}</span>
          </button>
        ))}
        <button className="nav-item subtle" onClick={onAddFolder}>
          <Icon name="plus" />
          <span>Add folder</span>
        </button>
      </div>
      <div className="nav-footer">
        {item("settings")}
        <button
          className="nav-item subtle"
          title="Quit Beacon and stop all servers"
          onClick={() => invoke("quit_app").catch((e) => onError(String(e)))}
        >
          <Icon name="power" />
          <span>Quit</span>
        </button>
      </div>
    </aside>
  );
}
