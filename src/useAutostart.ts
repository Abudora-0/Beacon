import { useEffect, useState } from "react";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";

/** Whether Windows starts Beacon at sign-in. */
export function useAutostart(onError: (message: string) => void) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    isEnabled()
      .then(setEnabled)
      .catch(() => {});
  }, []);

  async function set(on: boolean) {
    try {
      await (on ? enable() : disable());
      setEnabled(on);
    } catch (e) {
      onError(`Couldn't change the startup setting: ${e}`);
    }
  }

  return { enabled, set };
}
