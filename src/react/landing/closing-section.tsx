import logoDark from "../../assets/logo/shotmask-vertical-dark.png";
import logoLight from "../../assets/logo/shotmask-vertical-light.png";
import { useTranslation } from "../i18n";

export function ClosingSection() {
  const { t } = useTranslation();

  return (
    <div className="closing">
      <span className="closing-mark" aria-hidden="true">
        <img className="logo-light" src={logoLight} alt="" />
        <img className="logo-dark" src={logoDark} alt="" />
      </span>
      <p>{t("landing.closing.text")}</p>
    </div>
  );
}
