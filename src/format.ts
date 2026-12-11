import type { ProjectState } from "./types";

export function formatUptime(startedAt: number | null, now: number): string {
  if (!startedAt) return "0s";
  const s = Math.max(0, Math.floor((now - startedAt) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export const formatMemory = (mb: number) =>
  mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(0)} MB`;

export const projectUrl = (port: number) => `http://localhost:${port}`;

export const isRunning = (p: ProjectState) => p.status !== "stopped";
