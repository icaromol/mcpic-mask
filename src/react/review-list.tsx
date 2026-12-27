import type { Category } from "../core/detect/categories";
import type { Proposal } from "../ui/proposals";
import { useTranslation } from "./i18n";
import type { MessageKey } from "./i18n-core";

const categoryLabels: Record<Category, MessageKey> = {
  "api-key": "category.apiKey",
  "high-entropy": "category.highEntropy",
  password: "category.password",
  jwt: "category.jwt",
  "private-key": "category.privateKey",
  "connection-string": "category.connectionString",
  card: "category.card",
  email: "category.email",
  phone: "category.phone",
  "cpf-cnpj": "category.cpfCnpj",
  iban: "category.iban",
  ip: "category.ip",
  custom: "category.custom",
};

export function ReviewList({ proposals }: { proposals: Proposal[] }) {
  const { t } = useTranslation();

  return (
    <div className="review">
      <p
        className="visually-hidden"
        role="status"
        data-testid="review-status"
      />
      {proposals.length > 0 && (
        <>
          <p className="count" data-testid="proposal-count">
            {t("review.count", { count: proposals.length })}
          </p>
          <p className="hint">{t("review.hint")}</p>
          <ul className="proposals" aria-label={t("review.title")}>
            {proposals.map((proposal, index) => {
              const label = t(categoryLabels[proposal.category]);
              return (
                <li key={proposal.id}>
                  <span className="proposal-name">
                    {index + 1}. {label}
                  </span>
                  <button
                    type="button"
                    data-accept
                    aria-label={t("review.acceptBox", {
                      index: index + 1,
                      category: label,
                    })}
                  >
                    {t("review.accept")}
                  </button>
                  <button
                    type="button"
                    aria-label={t("review.dismissBox", {
                      index: index + 1,
                      category: label,
                    })}
                  >
                    {t("review.dismiss")}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="row">
            <button type="button" className="primary">
              {t("review.acceptAll")}
            </button>
            <button type="button">{t("review.dismissAll")}</button>
          </div>
        </>
      )}
    </div>
  );
}
