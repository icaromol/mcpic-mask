import { TOGGLES, type Toggle } from "../core/detect/categories";
import type { Proposal } from "../ui/proposals";
import { useTranslation } from "./i18n";
import type { MessageKey } from "./i18n-core";
import { ReviewList } from "./review-list";

const KIND_LABELS: Record<Toggle, MessageKey> = {
  secrets: "detect.kinds.secrets",
  email: "detect.kinds.email",
  phone: "detect.kinds.phone",
  "cpf-cnpj": "detect.kinds.cpfCnpj",
  iban: "detect.kinds.iban",
  ip: "detect.kinds.ip",
};

export function DetectPanel({ proposals }: { proposals: Proposal[] }) {
  const { t } = useTranslation();

  return (
    <fieldset className="group">
      <legend>{t("detect.title")}</legend>
      <p className="hint">{t("detect.hint")}</p>
      <fieldset className="kinds">
        <legend>{t("detect.kindsTitle")}</legend>
        {TOGGLES.map((toggle) => (
          <label key={toggle}>
            <input type="checkbox" value={toggle} defaultChecked />
            <span>{t(KIND_LABELS[toggle])}</span>
          </label>
        ))}
        <p className="hint">{t("detect.kindsHint")}</p>
      </fieldset>
      <fieldset className="terms">
        <legend>{t("detect.terms.title")}</legend>
        <p className="hint">{t("detect.terms.hint")}</p>
        <div className="field">
          <label htmlFor="term-input">{t("detect.terms.input")}</label>
          <input
            id="term-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={false}
          />
        </div>
        <div className="field">
          <label htmlFor="term-mode">{t("detect.terms.mode")}</label>
          <select id="term-mode" defaultValue="text">
            <option value="text">{t("detect.terms.modes.text")}</option>
            <option value="regex">{t("detect.terms.modes.regex")}</option>
          </select>
        </div>
        <button type="button" disabled>
          {t("detect.terms.add")}
        </button>
        <p className="visually-hidden" role="status" />
      </fieldset>
      <div className="row">
        <button type="button" className="primary grow">
          {t("detect.find")}
        </button>
      </div>
      <p className="notice" role="status" data-testid="detect-status" />
      <ReviewList proposals={proposals} />
    </fieldset>
  );
}
