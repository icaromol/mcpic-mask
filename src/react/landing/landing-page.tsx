import type { LoadedImage } from "../../input/load-image";
import { useTranslation } from "../i18n";
import { ImageInput } from "../image-input";
import { AtGlance } from "./at-glance";
import { ClosingSection } from "./closing-section";
import { CoversSection } from "./covers-section";
import { FaqSection } from "./faq-section";
import { HowItWorks } from "./how-it-works";
import { PrivacySection } from "./privacy-section";
import { RedactionBand } from "./redaction-band";
import { SiteFooter } from "./site-footer";
import { UseCases } from "./use-cases";

export function LandingPage({
  onLoad,
}: {
  onLoad: (image: LoadedImage) => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <main>
        <div className="hero-grid wrap">
          <header className="hero">
            <h2 className="hero-title">{t("landing.hero.title")}</h2>
            <p className="lede">{t("landing.hero.lede")}</p>
            <p className="status-line">{t("landing.hero.status")}</p>
          </header>
          <div className="app">
            <ImageInput onLoad={onLoad} />
          </div>
        </div>

        <div className="copy wrap">
          <AtGlance />
          <HowItWorks />
          <UseCases />
          <CoversSection />
          <PrivacySection />
          <RedactionBand />
          <FaqSection />
          <ClosingSection />
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
