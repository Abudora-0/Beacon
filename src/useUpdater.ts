import { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

type State = "idle" | "checking" | "available" | "none" | "downloading" | "error";

export function useUpdater(beforeInstall: () => Promise<void>) {
  const [version, setVersion] = useState<string | null>(null);
  const [state, setState] = useState<State>("idle");
  const [available, setAvailable] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<Update | null>(null);

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => {});
  }, []);

  function fail(e: unknown) {
    setError(String(e));
    setState("error");
  }

  async function checkNow() {
    setState("checking");
    setError(null);
    try {
      pending.current = await check();
      setAvailable(pending.current?.version ?? null);
      setState(pending.current ? "available" : "none");
    } catch (e) {
      fail(e);
    }
  }

  async function install() {
    const update = pending.current;
    if (!update) return;
    setState("downloading");
    try {
      await update.download();
      // The installer closes Beacon, which would orphan running servers.
      await beforeInstall();
      await update.install();
      await relaunch();
    } catch (e) {
      fail(e);
    }
  }

  const message = {
    idle: "Not checked yet",
    checking: "Checking for updates...",
    available: `Version ${available} is available`,
    none: "You're up to date",
    downloading: "Downloading update...",
    error: `Update check failed: ${error}`,
  }[state];

  return { version, state, message, checkNow, install };
}
