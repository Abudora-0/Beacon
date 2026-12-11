import type { ProjectState } from "../types";

/** The project's favicon, or its initial when it only has a stock one. */
export function ProjectIcon({ p, size = 30 }: { p: ProjectState; size?: number }) {
  return (
    <span className="project-icon" style={{ width: size, height: size, fontSize: size * 0.45 }}>
      {p.info.favicon ? (
        <img src={p.info.favicon} alt="" />
      ) : (
        p.info.name.charAt(0).toUpperCase()
      )}
    </span>
  );
}
