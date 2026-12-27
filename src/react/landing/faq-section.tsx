import { useTranslation } from "../i18n";

const questions = [
  "upload",
  "ready",
  "catch",
  "recover",
  "open",
  "cost",
] as const;

export function FaqSection() {
  const { t } = useTranslation();

  return (
    <section aria-labelledby="questions">
      <div className="faq">
        <h2 id="questions">{t("landing.faq.title")}</h2>
        <div className="faq-list">
          {questions.map((question, index) => (
            <details key={question} open={index === 0}>
              <summary>
                <h3>{t(`landing.faq.${question}.q`)}</h3>
              </summary>
              <p>{t(`landing.faq.${question}.a`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
