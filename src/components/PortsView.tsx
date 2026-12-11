import { openUrl } from "@tauri-apps/plugin-opener";
import { projectUrl } from "../format";
import type { Projects } from "../useProjects";

export function PortsView({ projects }: { projects: Projects }) {
  const rows = projects.list
    .filter((p) => p.port)
    .sort((a, b) => a.port! - b.port!);

  if (rows.length === 0) {
    return <p className="empty">No ports in use. Running projects appear here.</p>;
  }

  return (
    <div className="ports">
      <table>
        <thead>
          <tr>
            <th scope="col">Port</th>
            <th scope="col">Project</th>
            <th scope="col">Framework</th>
            <th scope="col">PID</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.info.path}>
              <td className="port">{p.port}</td>
              <th scope="row">{p.info.name}</th>
              <td>{p.info.framework}</td>
              <td>{p.pid ?? "Built-in server"}</td>
              <td className="ports-actions">
                <button className="btn" onClick={() => openUrl(projectUrl(p.port!)).catch(() => {})}>
                  Open
                </button>
                <button className="btn" onClick={() => projects.stop(p.info.path)}>
                  Stop
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
