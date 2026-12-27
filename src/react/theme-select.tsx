import { type ChangeEvent, useEffect } from "react";
import { isTheme, systemDark, themes } from "../ui/theme-core";
import { useTranslation } from "./i18n";
import { chooseTheme, followSystem, useTheme } from "./theme";

export function ThemeSelect() {
  const { t } = useTranslation();
  const theme = useTheme();

  useEffect(() => {
    const media = systemDark();
    media.addEventListener("change", followSystem);
    return () => media.removeEventListener("change", followSystem);
  }, []);

  function onChange(event: ChangeEvent<HTMLSelectElement>) {
    const chosen = event.target.value;
    if (!isTheme(chosen)) return;
    chooseTheme(chosen);
  }

  return (
    <div>
      <label className="visually-hidden" htmlFor="theme">
        {t("theme.label")}
      </label>
      <select id="theme" value={theme} onChange={onChange}>
        {themes.map((option) => (
          <option key={option} value={option}>
            {t(`theme.${option}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
