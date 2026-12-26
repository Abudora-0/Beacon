import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { legacyRoots, useStored } from "./storage";
import { isRunning } from "./format";
import type {
  ExitInfo,
  LogLine,
  ProcStat,
  ProjectInfo,
  ProjectState,
  RunningInfo,
  StartResult,
} from "./types";

const MAX_LOG_LINES = 1000;
// A busy server prints faster than the window can redraw.
const LOG_FLUSH_MS = 80;

const idle = {
  status: "stopped",
  pid: null,
  port: null,
  started_at: null,
  cpu: null,
  memMb: null,
} as const;

export function useProjects() {
  const [roots, setRoots] = useStored<string[]>("beacon-roots", legacyRoots);
  const [excluded, setExcluded] = useStored<string[]>("beacon-excluded", []);
  const [scripts, setScripts] = useStored<Record<string, string>>("beacon-scripts", {});
  const [ports, setPorts] = useStored<Record<string, number>>("beacon-port-overrides", {});
  const [pinned, setPinned] = useStored<string[]>("beacon-pins", []);
  const [projects, setProjects] = useState<Record<string, ProjectState>>({});
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Event handlers outlive renders, so they read the latest values from here.
  const latest = useRef({ projects, scripts, ports });
  latest.current = { projects, scripts, ports };
  const restartPending = useRef(new Set<string>());
  const logId = useRef(0);
  const pendingLogs = useRef(new Map<string, LogLine[]>());
  const flushTimer = useRef<number>(undefined);
  const scanId = useRef(0);

  const logLine = useCallback(
    (text: string): LogLine => ({ id: ++logId.current, at: Date.now(), text }),
    []
  );

  const patch = useCallback((path: string, change: (p: ProjectState) => Partial<ProjectState>) => {
    setProjects((prev) => {
      const p = prev[path];
      return p ? { ...prev, [path]: { ...p, ...change(p) } } : prev;
    });
  }, []);

  const flushLogs = useCallback(() => {
    clearTimeout(flushTimer.current);
    flushTimer.current = undefined;
    const batch = pendingLogs.current;
    if (batch.size === 0) return;
    pendingLogs.current = new Map();
    setProjects((prev) => {
      const next = { ...prev };
      for (const [path, lines] of batch) {
        const p = next[path];
        if (!p) continue;
        next[path] = {
          ...p,
          logs: [...p.logs, ...lines].slice(-MAX_LOG_LINES),
          status: p.status === "starting" ? "running" : p.status,
        };
      }
      return next;
    });
  }, []);

  const scan = useCallback(async () => {
    const id = ++scanId.current;
    setScanning(true);
    setError(null);
    try {
      const results = await Promise.allSettled(
        roots.map((root) => invoke<ProjectInfo[]>("scan_projects", { root, excluded }))
      );
      const found = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
      const failed = roots.filter((_, i) => results[i].status === "rejected");
      const running = new Map(
        (await invoke<RunningInfo[]>("get_running")).map((r) => [r.path, r])
      );

      // A newer scan has started since; its result is the one that counts.
      if (id !== scanId.current) return;
      setProjects((prev) => {
        const next: Record<string, ProjectState> = {};
        // A running server stays listed even if its folder was removed, so it
        // can still be stopped.
        for (const p of Object.values(prev)) {
          if (isRunning(p)) next[p.info.path] = p;
        }
        for (const info of found) {
          const old = prev[info.path];
          const live = running.get(info.path);
          next[info.path] = {
            info,
            ...idle,
            ...(live && {
              status: live.installing ? "installing" : "running",
              pid: live.pid,
              port: live.port,
              started_at: live.started_at,
            }),
            cpu: old?.cpu ?? null,
            memMb: old?.memMb ?? null,
            logs: old?.logs ?? [],
            failure: old?.failure ?? null,
            conflictPort: old?.conflictPort ?? null,
          };
        }
        return next;
      });
      if (failed.length > 0) setError(`Couldn't scan: ${failed.join(", ")}`);
    } catch (e) {
      setError(String(e));
    } finally {
      if (id === scanId.current) {
        setScanning(false);
        setLoaded(true);
      }
    }
  }, [roots, excluded]);

  const rescan = useRef(scan);
  rescan.current = scan;

  useEffect(() => {
    scan();
  }, [scan]);

  const scriptFor = useCallback(
    (p: ProjectState) => {
      const chosen = latest.current.scripts[p.info.path];
      return chosen && chosen in p.info.scripts ? chosen : p.info.dev_script;
    },
    []
  );

  const canStart = useCallback(
    (p: ProjectState) =>
      !p.info.is_self && !isRunning(p) && (p.info.kind === "static" || scriptFor(p) !== null),
    [scriptFor]
  );

  const start = useCallback(
    async (path: string) => {
      const p = latest.current.projects[path];
      if (!p || !canStart(p)) return;
      setError(null);
      patch(path, () => ({ ...idle, status: "starting", logs: [], failure: null }));
      const port = latest.current.ports[path];
      try {
        const result =
          p.info.kind === "static"
            ? await invoke<StartResult>("start_static_project", { path, port })
            : await invoke<StartResult>("start_project", {
                path,
                script: scriptFor(p),
                packageManager: p.info.package_manager,
                port,
              });
        // A server that died instantly has already reported its exit.
        patch(path, (cur) =>
          cur.status === "stopped" ? {} : { pid: result.pid, started_at: result.started_at }
        );
      } catch (e) {
        setError(String(e));
        patch(path, () => ({ status: "stopped" }));
      }
    },
    [canStart, patch, scriptFor]
  );

  const install = useCallback(
    async (path: string) => {
      const p = latest.current.projects[path];
      if (!p || isRunning(p)) return;
      setError(null);
      patch(path, () => ({ ...idle, status: "installing", logs: [], failure: null }));
      try {
        const result = await invoke<StartResult>("install_dependencies", {
          path,
          packageManager: p.info.package_manager,
        });
        patch(path, (cur) =>
          cur.status === "stopped" ? {} : { pid: result.pid, started_at: result.started_at }
        );
      } catch (e) {
        setError(String(e));
        patch(path, () => ({ status: "stopped" }));
      }
    },
    [patch]
  );

  const stop = useCallback(async (path: string): Promise<boolean> => {
    const p = latest.current.projects[path];
    try {
      await invoke(p?.info.kind === "static" ? "stop_static_project" : "stop_project", { path });
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    }
  }, []);

  const restart = useCallback(
    async (path: string) => {
      restartPending.current.add(path);
      // If stopping failed no exit event will come, so don't leave the flag set.
      if (!(await stop(path))) restartPending.current.delete(path);
    },
    [stop]
  );

  const stopAll = useCallback(async () => {
    const running = Object.values(latest.current.projects).filter(isRunning);
    await Promise.all(running.map((p) => stop(p.info.path)));
  }, [stop]);

  useEffect(() => {
    const unlisteners = [
      listen<{ path: string; line: string }>("project-log", ({ payload }) => {
        const lines = pendingLogs.current.get(payload.path) ?? [];
        lines.push(logLine(payload.line));
        if (lines.length > MAX_LOG_LINES) lines.shift();
        pendingLogs.current.set(payload.path, lines);
        flushTimer.current ??= window.setTimeout(flushLogs, LOG_FLUSH_MS);
      }),
      listen<{ path: string; port: number }>("project-port", ({ payload }) => {
        patch(payload.path, () => ({ port: payload.port, status: "running" }));
      }),
      listen<ExitInfo>("project-exited", ({ payload }) => {
        // The last lines of output belong above the exit message.
        flushLogs();
        const { path, unexpected, reason, code, port, install } = payload;
        const exit = code != null ? ` (code ${code})` : "";
        const message =
          reason === "port_conflict"
            ? "Port already in use by another process."
            : reason === "install_failed"
              ? `Installing dependencies failed${exit}.`
              : `Exited unexpectedly${exit}.`;
        const entry = unexpected
          ? logLine(`⚠ ${message}`)
          : install && code === 0
            ? logLine("Dependencies installed.")
            : null;
        patch(path, (p) => ({
          ...idle,
          failure: unexpected ? reason : null,
          conflictPort:
            reason === "port_conflict" ? (port ?? latest.current.ports[path] ?? null) : null,
          logs: entry ? [...p.logs, entry].slice(-MAX_LOG_LINES) : p.logs,
        }));
        if (unexpected) {
          try {
            sendNotification({
              title: latest.current.projects[path]?.info.name ?? path,
              body: message,
            });
          } catch {
            // Notifications are best effort.
          }
        }
        // Workspace members share what was just installed.
        if (install && !unexpected) rescan.current();
        if (restartPending.current.delete(path)) {
          setTimeout(() => start(path), 450);
        }
      }),
    ];
    return () => {
      unlisteners.forEach((u) => u.then((off) => off()).catch(() => {}));
    };
  }, [flushLogs, logLine, patch, start]);

  // Poll CPU and memory while anything is running.
  useEffect(() => {
    const id = setInterval(async () => {
      if (!Object.values(latest.current.projects).some(isRunning)) return;
      try {
        const stats = await invoke<ProcStat[]>("get_process_stats");
        setProjects((prev) => {
          const next = { ...prev };
          for (const s of stats) {
            const p = next[s.path];
            if (p && isRunning(p)) next[s.path] = { ...p, cpu: s.cpu, memMb: s.mem_mb };
          }
          return next;
        });
      } catch {
        // Try again on the next tick.
      }
    }, 3000);
    return () => clearInterval(id);
  }, []);

  const enableNotifications = useCallback(() => {
    requestPermission()
      .then((res) => setNotifications(res === "granted"))
      .catch(() => setNotifications(false));
  }, []);

  useEffect(() => {
    isPermissionGranted()
      .then((granted) => (granted ? setNotifications(true) : enableNotifications()))
      .catch(() => setNotifications(false));
  }, [enableNotifications]);

  const addTo = (list: string[], value: string) =>
    list.includes(value) ? list : [...list, value];

  return {
    list: Object.values(projects),
    projects,
    roots,
    addRoot: (r: string) => setRoots((prev) => addTo(prev, r)),
    removeRoot: (r: string) => setRoots((prev) => prev.filter((x) => x !== r)),
    excluded,
    addExcluded: (r: string) => setExcluded((prev) => addTo(prev, r)),
    removeExcluded: (r: string) => setExcluded((prev) => prev.filter((x) => x !== r)),
    pinned,
    togglePin: (path: string) =>
      setPinned((prev) =>
        prev.includes(path) ? prev.filter((x) => x !== path) : [...prev, path]
      ),
    scriptFor,
    setScript: (path: string, script: string) =>
      setScripts((prev) => ({ ...prev, [path]: script })),
    ports,
    setPort: (path: string, port: number | null) =>
      setPorts((prev) => {
        const next = { ...prev };
        if (port === null) delete next[path];
        else next[path] = port;
        return next;
      }),
    clearLogs: (path: string) => {
      pendingLogs.current.delete(path);
      patch(path, () => ({ logs: [] }));
    },
    loaded,
    canStart,
    start,
    install,
    stop,
    restart,
    stopAll,
    scan,
    scanning,
    error,
    setError,
    notifications,
    enableNotifications,
  };
}

export type Projects = ReturnType<typeof useProjects>;
