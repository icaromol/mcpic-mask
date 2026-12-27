import { useTranslation } from "../i18n";

export function RedactionBand() {
  const { t } = useTranslation();

  return (
    <section className="band" aria-labelledby="blur-is-not-redaction">
      <div className="band-grid">
        <div className="text">
          <h2 id="blur-is-not-redaction">{t("landing.band.title")}</h2>
          <p>{t("landing.band.p1")}</p>
          <p className="sources">
            <a href="https://crysp.petsymposium.org/popets/2016/popets-2016-0047.pdf">
              {t("landing.band.studyLink")}
            </a>
            <a href="https://bishopfox.com/blog/unredacter-tool-never-pixelation">
              {t("landing.band.toolLink")}
            </a>
          </p>
          <p>{t("landing.band.p2")}</p>
        </div>
        <svg
          className="redact"
          viewBox="0 0 19 12"
          aria-hidden="true"
          focusable="false"
          fill="currentColor"
          shapeRendering="crispEdges"
        >
          <rect x="0" y="0" width="19" height="2" fillOpacity="0.5" />
          <rect x="0" y="3" width="19" height="2" fillOpacity="0.35" />
          <rect x="0" y="6" width="19" height="2" fillOpacity="0.7" />
          <rect x="0" y="9" width="14" height="2" fillOpacity="0.25" />
        </svg>
      </div>
    </section>
  );
}
