import { useCallback, useState } from "react";

function read<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** State mirrored to localStorage. */
export function useStored<T>(key: string, fallback: T | (() => T)) {
  const [value, setValue] = useState<T>(() =>
    read(key, typeof fallback === "function" ? (fallback as () => T)() : fallback)
  );
  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const result = typeof next === "function" ? (next as (prev: T) => T)(prev) : next;
        localStorage.setItem(key, JSON.stringify(result));
        return result;
      });
    },
    [key]
  );
  return [value, update] as const;
}

/** Folders saved by versions released under the app's earlier names. */
export function legacyRoots(): string[] {
  const list = read<string[]>("servo-roots", []);
  if (list.length > 0) return list;
  const single = localStorage.getItem("servo-root") ?? localStorage.getItem("devdeck-root");
  return single ? [single] : [];
}
