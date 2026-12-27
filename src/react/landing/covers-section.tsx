import { useTranslation } from "../i18n";

const covers = [
  { key: "solid", available: true },
  { key: "label", available: true },
  { key: "replacement", available: true },
  { key: "stripes", available: true },
  { key: "blur", available: true },
] as const;

export function CoversSection() {
  const { t } = useTranslation();

  return (
    <section className="ruled" aria-labelledby="covers">
      <div className="section-head">
        <h2 id="covers">{t("landing.covers.title")}</h2>
        <p>{t("landing.covers.intro")}</p>
      </div>
      <ul className="covers">
        {covers.map((cover) => (
          <li key={cover.key}>
            <h3>{t(`landing.covers.${cover.key}.title`)}</h3>
            <p>{t(`landing.covers.${cover.key}.body`)}</p>
            <span className={cover.available ? "badge available" : "badge"}>
              {cover.available
                ? t("landing.covers.available")
                : t("landing.covers.planned")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
