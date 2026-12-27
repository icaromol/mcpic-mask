import { useTranslation } from "../i18n";

const cases = ["token", "password", "personal", "env"] as const;

export function UseCases() {
  const { t } = useTranslation();

  return (
    <section className="ruled" aria-labelledby="what-people-hide">
      <div className="section-head">
        <h2 id="what-people-hide">{t("landing.useCases.title")}</h2>
        <p>{t("landing.useCases.intro")}</p>
      </div>
      <ul className="use-cases">
        {cases.map((item) => (
          <li key={item}>
            <h3>{t(`landing.useCases.${item}.title`)}</h3>
            <p>{t(`landing.useCases.${item}.body`)}</p>
          </li>
        ))}
      </ul>
      <p className="use-cases-note">{t("landing.useCases.manualNote")}</p>
    </section>
  );
}
