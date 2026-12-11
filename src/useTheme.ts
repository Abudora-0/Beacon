import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useStored } from "./storage";

export type ThemePreference = "system" | "light" | "dark";

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

export function useTheme() {
  const [preference, setPreference] = useStored<ThemePreference>("beacon-theme", "system");
  const [systemDark, setSystemDark] = useState(darkQuery.matches);
  const theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;

  useEffect(() => {
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    darkQuery.addEventListener("change", onChange);
    return () => darkQuery.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Keeps the native title bar in step with the app.
  useEffect(() => {
    getCurrentWindow()
      .setTheme(preference === "system" ? null : preference)
      .catch(() => {});
  }, [preference]);

  return { preference, setPreference, theme };
}
