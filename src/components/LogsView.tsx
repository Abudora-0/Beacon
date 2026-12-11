import { useState } from "react";
import { isRunning } from "../format";
import type { Projects } from "../useProjects";
import { LogPane } from "./LogPane";
import { ProjectIcon } from "./ProjectIcon";

export function LogsView({ projects }: { projects: Projects }) {
  const [selected, setSelected] = useState<string | null>(null);
  // Stopped projects stay listed while they have output, so crashes can be read.
  const withOutput = projects.list.filter((p) => isRunning(p) || p.logs.length > 0);
  const active = withOutput.find((p) => p.info.path === selected) ?? withOutput[0];

  if (!active) {
    return <p className="empty">Start a project to see its output here.</p>;
  }

  return (
    <div className="logs-view">
      <div className="logs-list">
        {withOutput.map((p) => (
          <button
            key={p.info.path}
            className={`logs-item ${p === active ? "active" : ""}`}
            onClick={() => setSelected(p.info.path)}
          >
            <ProjectIcon p={p} size={24} />
            <span>{p.info.name}</span>
            <i className={`status-dot ${p.status}`} />
          </button>
        ))}
      </div>
      <LogPane
        key={active.info.path}
        lines={active.logs}
        placeholder="Waiting for output..."
        onClear={() => projects.clearLogs(active.info.path)}
      />
    </div>
  );
}
