export interface ProjectInfo {
  name: string;
  path: string;
  framework: string;
  dev_script: string | null;
  scripts: Record<string, string>;
  favicon: string | null;
  kind: "npm" | "static";
  package_manager: string;
  is_self: boolean;
  needs_install: boolean;
}

export interface RunningInfo {
  path: string;
  pid: number | null;
  port: number | null;
  script: string;
  started_at: number;
  installing: boolean;
}

export interface StartResult {
  pid: number | null;
  started_at: number;
}

export interface ProcStat {
  path: string;
  cpu: number;
  mem_mb: number;
}

export interface ExitInfo {
  path: string;
  unexpected: boolean;
  reason: "port_conflict" | "crashed" | "install_failed" | null;
  code: number | null;
  port: number | null;
  install: boolean;
}

export type Status = "stopped" | "starting" | "running" | "installing";

export interface LogLine {
  id: number;
  at: number;
  text: string;
}

export interface ProjectState {
  info: ProjectInfo;
  status: Status;
  pid: number | null;
  port: number | null;
  started_at: number | null;
  logs: LogLine[];
  cpu: number | null;
  memMb: number | null;
  /** Why the last run ended, when it wasn't stopped on purpose. */
  failure: ExitInfo["reason"];
  conflictPort: number | null;
}
