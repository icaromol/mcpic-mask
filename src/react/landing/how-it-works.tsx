import { useTranslation } from "../i18n";

const steps = [
  { key: "load", rank: 1, available: true },
  { key: "find", rank: 2, available: true },
  { key: "cover", rank: 3, available: true },
  { key: "export", rank: 4, available: true },
] as const;

const blocks = [1, 2, 3, 4];

export function HowItWorks() {
  const { t } = useTranslation();

  return (
    <section className="ruled" aria-labelledby="how-it-works">
      <div className="how">
        <div className="section-head">
          <h2 id="how-it-works">{t("landing.how.title")}</h2>
          <p>{t("landing.how.intro")}</p>
        </div>
        <ol className="stepper">
          {steps.map((step) => (
            <li key={step.key}>
              <span className="tally" aria-hidden="true">
                {blocks.slice(0, step.rank).map((block) => (
                  <i key={block} />
                ))}
              </span>
              <strong>{t(`landing.how.${step.key}.title`)}</strong>
              <span className="step-line">
                {t(`landing.how.${step.key}.summary`)}
              </span>
              <span className={step.available ? "badge available" : "badge"}>
                {step.available
                  ? t("landing.how.available")
                  : t("landing.how.development")}
              </span>
              <details className="step-more">
                <summary
                  aria-label={t("landing.how.readMore", {
                    step: t(`landing.how.${step.key}.title`),
                  })}
                >
                  {t("landing.how.more")}
                </summary>
                <p>{t(`landing.how.${step.key}.detail`)}</p>
              </details>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
