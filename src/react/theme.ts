import { useSyncExternalStore } from "react";
import {
  applyTheme,
  savedTheme,
  saveTheme,
  type Theme,
} from "../ui/theme-core";

let current: Theme = savedTheme();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => current);
}

export function chooseTheme(chosen: Theme) {
  current = chosen;
  applyTheme(chosen);
  saveTheme(chosen);
  for (const listener of listeners) listener();
}

export function followSystem() {
  if (current === "system") applyTheme(current);
}
