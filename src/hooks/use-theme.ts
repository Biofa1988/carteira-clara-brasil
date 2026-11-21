import { useCallback, useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
export const THEME_STORAGE_KEY = "trackfii-theme";
/** Runs in <head> before paint so a saved light theme doesn't flash dark. */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light")document.documentElement.classList.add("light")}catch(e){}`;

const listeners = new Set<() => void>();
const read = (): Theme => (document.documentElement.classList.contains("light") ? "light" : "dark");

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useTheme() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "dark");
  const setTheme = useCallback((t: Theme) => {
    document.documentElement.classList.toggle("light", t === "light");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, t);
    } catch {
      /* private mode: theme just won't persist */
    }
    listeners.forEach((l) => l());
  }, []);
  return { theme, setTheme, toggle: () => setTheme(theme === "light" ? "dark" : "light") };
}
