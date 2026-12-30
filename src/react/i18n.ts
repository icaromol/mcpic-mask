import {
  type Context,
  createContext,
  useContext,
  useSyncExternalStore,
} from "react";
import type { Locale } from "../i18n/locales";
import en from "../i18n/messages/en.json";
import {
  createI18n,
  type MessageKey,
  type MessageSchema,
  type Named,
} from "./i18n-core";

const loaders = import.meta.glob<{ default: MessageSchema }>([
  "../i18n/messages/*.json",
  "!../i18n/messages/en.json",
]);

export const i18n = createI18n(
  en,
  (locale) => loaders[`../i18n/messages/${locale}.json`],
);

export const { defaultLabels, savedLocale, setLocale, chooseLocale } = i18n;

/** What the host sets for one editor. */
export const HostText: Context<{
  locale?: Locale | undefined;
  linkErrorMessage?: string | undefined;
  ocrBase?: string | undefined;
}> = createContext({});

export function useTranslation() {
  const { locale: pinned } = useContext(HostText);
  const snapshot = () => i18n.shownLocale(pinned);
  const locale = useSyncExternalStore(i18n.subscribe, snapshot, snapshot);
  return {
    t: (key: MessageKey, named?: Named) => i18n.t(key, named, locale),
    locale,
  };
}
