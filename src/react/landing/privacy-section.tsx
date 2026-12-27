import { useTranslation } from "../i18n";

export function PrivacySection() {
  const { t } = useTranslation();

  return (
    <section className="ruled" aria-labelledby="what-stays-on-your-device">
      <div className="device">
        <div className="main">
          <h2 id="what-stays-on-your-device">{t("landing.privacy.title")}</h2>
          <p>{t("landing.privacy.body")}</p>
        </div>
        <div className="check">
          <h3>{t("landing.privacy.checkTitle")}</h3>
          <ol>
            <li>
              <span>{t("landing.privacy.check1")}</span>
            </li>
            <li>
              <span>{t("landing.privacy.check2")}</span>
            </li>
            <li>
              <span>{t("landing.privacy.check3")}</span>
            </li>
          </ol>
          <p>{t("landing.privacy.checkNote")}</p>
        </div>
      </div>
    </section>
  );
}
