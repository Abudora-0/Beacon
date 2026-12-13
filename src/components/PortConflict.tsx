import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Projects } from "../useProjects";
import { ConfirmDialog } from "./Dialogs";

interface Owner {
  pid: number;
  name: string;
}

interface Props {
  port: number | null;
  path: string;
  projects: Projects;
}

/** Says who holds the port a project wanted, and offers to end that process. */
export function PortConflict({ port, path, projects }: Props) {
  // undefined while looking, null when nothing is listening any more.
  const [owner, setOwner] = useState<Owner | null | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);

  const look = useCallback(() => {
    if (!port) return;
    invoke<Owner | null>("port_owner", { port })
      .then(setOwner)
      .catch(() => setOwner(null));
  }, [port]);

  useEffect(look, [look]);

  async function endAndStart() {
    try {
      await invoke("free_port", { port, pid: owner?.pid });
      await projects.start(path);
    } catch (e) {
      projects.setError(String(e));
      look();
    }
  }

  if (!port) {
    return <p className="notice">That port is already taken. Set another one and start again.</p>;
  }

  return (
    <div className="notice">
      <span>
        {owner
          ? `Port ${port} is in use by ${owner.name} (PID ${owner.pid}).`
          : owner === null
            ? `Port ${port} is free now. Try starting again.`
            : `Port ${port} was already taken.`}
      </span>
      {owner && (
        <button className="btn" onClick={() => setConfirming(true)}>
          End it and start
        </button>
      )}
      {confirming && owner && (
        <ConfirmDialog
          title={`End ${owner.name}?`}
          message={`This closes process ${owner.pid}, which is using port ${port}. Anything unsaved in it is lost.`}
          action="End and start"
          onConfirm={endAndStart}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
