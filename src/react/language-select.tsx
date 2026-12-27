import { type ChangeEvent, useState } from "react";
import { isLocale, localeIds, SUPPORTED_LOCALES } from "../i18n/locales";
import { chooseLocale, useTranslation } from "./i18n";

export function LanguageSelect() {
  const { t, locale } = useTranslation();
  // What the select shows while a chosen language is still loading.
  const [choice, setChoice] = useState<string | null>(null);

  async function onChange(event: ChangeEvent<HTMLSelectElement>) {
    const chosen = event.target.value;
    if (!isLocale(chosen)) return;
    setChoice(chosen);
    await chooseLocale(chosen);
    // Only the latest choice may put the select back; an overtaken one leaves the newer choice alone.
    setChoice((current) => (current === chosen ? null : current));
  }

  return (
    <div>
      <label className="visually-hidden" htmlFor="language">
        {t("language.label")}
      </label>
      <select id="language" value={choice ?? locale} onChange={onChange}>
        {localeIds.map((id) => (
          <option key={id} value={id}>
            {SUPPORTED_LOCALES[id]}
          </option>
        ))}
      </select>
    </div>
  );
}
