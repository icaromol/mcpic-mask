export const themes = ["light", "dark", "system"] as const;
export type Theme = (typeof themes)[number];

// public/theme-init.js applies the stored choice before the first paint with the same rule.
const STORAGE_KEY = "theme";

export function parseTheme(value: string | null): Theme {
  return themes.find((theme) => theme === value) ?? "system";
}

export function isTheme(value: string): value is Theme {
  return themes.some((theme) => theme === value);
}

export function savedTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "system";
  }
}

export const systemDark = () => matchMedia("(prefers-color-scheme: dark)");

export function isDark(theme: Theme, systemPrefersDark: boolean): boolean {
  return theme === "dark" || (theme === "system" && systemPrefersDark);
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle(
    "dark",
    isDark(theme, systemDark().matches),
  );
}

export function saveTheme(chosen: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, chosen);
  } catch {
    // Private mode: the choice just doesn't persist.
  }
}
