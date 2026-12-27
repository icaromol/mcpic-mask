import { useSyncExternalStore } from "react";
import en from "../i18n/messages/en.json";
import { createI18n, type MessageSchema } from "./i18n-core";

const loaders = import.meta.glob<{ default: MessageSchema }>([
  "../i18n/messages/*.json",
  "!../i18n/messages/en.json",
]);

export const i18n = createI18n(
  en,
  (locale) => loaders[`../i18n/messages/${locale}.json`],
);

export const { defaultLabels, savedLocale, setLocale, chooseLocale } = i18n;

export function useTranslation() {
  const locale = useSyncExternalStore(
    i18n.subscribe,
    i18n.getLocale,
    i18n.getLocale,
  );
  return { t: i18n.t, n: i18n.n, locale };
}
