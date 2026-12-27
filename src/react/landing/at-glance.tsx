import { useTranslation } from "../i18n";
import { repository } from "../links";

export function AtGlance() {
  const { t } = useTranslation();

  return (
    <section aria-labelledby="at-a-glance">
      <h2 id="at-a-glance" className="visually-hidden">
        {t("landing.glance.title")}
      </h2>
      <ul className="glance">
        <li className="private">
          <span className="glyph" aria-hidden="true" />
          <h3>{t("landing.glance.private.title")}</h3>
          <p>{t("landing.glance.private.body")}</p>
        </li>
        <li className="browser">
          <span className="glyph" aria-hidden="true" />
          <h3>{t("landing.glance.browser.title")}</h3>
          <p>{t("landing.glance.browser.body")}</p>
        </li>
        <li className="formats">
          <span className="glyph" aria-hidden="true" />
          <h3>{t("landing.glance.formats.title")}</h3>
          <p>{t("landing.glance.formats.body")}</p>
        </li>
        <li className="free">
          <span className="glyph" aria-hidden="true" />
          <h3>{t("landing.glance.free.title")}</h3>
          <p>
            {t("landing.glance.free.body")}{" "}
            <a href={repository} rel="noopener">
              {t("landing.glance.free.link")}
            </a>
          </p>
        </li>
      </ul>
    </section>
  );
}
