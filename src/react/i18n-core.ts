import { DEFAULT_LOCALE, type Locale } from "../i18n/locales";
import type en from "../i18n/messages/en.json";

export type MessageSchema = typeof en;

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];

export type MessageKey = Paths<MessageSchema>;

export type Named = Record<string, unknown>;

type Loader = () => Promise<{ default: MessageSchema }>;

const STORAGE_KEY = "locale";

export function interpolate(template: string, named: Named = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) =>
    String(named[name] ?? ""),
  );
}

function lookup(tree: unknown, key: string): string | undefined {
  let node = tree;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

export function createI18n(
  defaultMessages: MessageSchema,
  loaderOf: (locale: Locale) => Loader | undefined,
) {
  const messages = new Map<string, MessageSchema>([
    [DEFAULT_LOCALE, defaultMessages],
  ]);
  const listeners = new Set<() => void>();
  let locale: string = DEFAULT_LOCALE;
  let latestSelection = 0;

  function translate(key: MessageKey, named: Named | undefined, into: string) {
    const template =
      lookup(messages.get(into), key) ??
      lookup(messages.get(DEFAULT_LOCALE), key) ??
      key;
    return interpolate(template, named);
  }

  function t(key: MessageKey, named?: Named, into = locale): string {
    return translate(key, named, into);
  }

  function n(value: number): string {
    return new Intl.NumberFormat(locale).format(value);
  }

  function getLocale(): string {
    return locale;
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function loadLocale(target: Locale): Promise<void> {
    if (messages.has(target)) return;
    const load = loaderOf(target);
    if (load) messages.set(target, (await load()).default);
  }

  // The default label of every loaded language, so a stored default does not pin the language.
  function defaultLabels(): string[] {
    return [...messages.keys()].map((id) =>
      translate("cover.defaultLabel", undefined, id),
    );
  }

  function notify(): void {
    for (const listener of listeners) listener();
  }

  // Fetches a language for one editor, leaving the page's alone. A failed file leaves English.
  function preload(target: Locale): Promise<void> {
    return loadLocale(target).then(notify, () => {});
  }

  // The language on screen: an editor pinned to one shows English until its file is here.
  function shownLocale(pinned?: Locale): string {
    if (!pinned) return locale;
    return messages.has(pinned) ? pinned : DEFAULT_LOCALE;
  }

  // A locale file that fails to load leaves the current locale in place, so the page still mounts.
  // A selection that a newer one overtook while loading applies nothing and returns false.
  async function setLocale(target: Locale): Promise<boolean> {
    const selection = ++latestSelection;
    try {
      await loadLocale(target);
    } catch {
      return false;
    }
    if (selection !== latestSelection) return false;
    locale = target;
    document.documentElement.lang = target;
    document.title = t("app.title");
    notify();
    return true;
  }

  function savedLocale(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  async function chooseLocale(target: Locale): Promise<boolean> {
    if (!(await setLocale(target))) return false;
    try {
      localStorage.setItem(STORAGE_KEY, target);
    } catch {
      // Private mode: the choice just doesn't persist.
    }
    return true;
  }

  return {
    t,
    n,
    getLocale,
    subscribe,
    preload,
    shownLocale,
    defaultLabels,
    setLocale,
    savedLocale,
    chooseLocale,
  };
}
