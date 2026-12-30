import { useEffect, useRef, useState } from "react";
import type { Category } from "../core/detect/categories";
import type { Proposal } from "../ui/proposals";
import { useTranslation } from "./i18n";
import type { MessageKey } from "./i18n-core";

interface ReviewListProps {
  proposals: Proposal[];
  onAccept: (id: number) => void;
  onDismiss: (id: number) => void;
  onAcceptAll: () => void;
  onDismissAll: () => void;
  onHighlight: (id: number | null) => void;
  onEmptied: () => void;
}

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

export function ReviewList({
  proposals,
  onAccept,
  onDismiss,
  onAcceptAll,
  onDismissAll,
  onHighlight,
  onEmptied,
}: ReviewListProps) {
  const { t } = useTranslation();
  const list = useRef<HTMLUListElement>(null);
  const settling = useRef<number | null>(null);
  // Kept as key and count, so it follows a change of language.
  const [announcement, setAnnouncement] = useState<[MessageKey, number]>();

  // Once an item is gone, focus goes to the item that took its place, or out of the list.
  useEffect(() => {
    const index = settling.current;
    if (index === null) return;
    settling.current = null;
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>(
      "button[data-accept]",
    );
    const next = buttons?.[Math.min(index, (buttons?.length ?? 0) - 1)];
    if (next) next.focus();
    else onEmptied();
  });

  const label = (proposal: Proposal) => t(categoryLabels[proposal.category]);

  function resolve(kind: "accept" | "dismiss", proposal: Proposal) {
    const index = proposals.indexOf(proposal);
    const left = proposals.length - 1;
    if (kind === "accept") onAccept(proposal.id);
    else onDismiss(proposal.id);
    setAnnouncement([
      kind === "accept" ? "review.accepted" : "review.dismissed",
      left,
    ]);
    onHighlight(null);
    settling.current = index;
  }

  function resolveAll(kind: "accept" | "dismiss") {
    setAnnouncement([
      kind === "accept" ? "review.acceptedAll" : "review.dismissedAll",
      proposals.length,
    ]);
    if (kind === "accept") onAcceptAll();
    else onDismissAll();
    onHighlight(null);
    settling.current = 0;
  }

  return (
    <div className="review">
      <p className="visually-hidden" role="status" data-testid="review-status">
        {announcement && t(announcement[0], { count: announcement[1] })}
      </p>
      {proposals.length > 0 && (
        <>
          <p className="count" data-testid="proposal-count">
            {t("review.count", { count: proposals.length })}
          </p>
          <p className="hint">{t("review.hint")}</p>
          <ul ref={list} className="proposals" aria-label={t("review.title")}>
            {proposals.map((proposal, index) => (
              <li
                key={proposal.id}
                onMouseEnter={() => onHighlight(proposal.id)}
                onMouseLeave={() => onHighlight(null)}
                onFocus={() => onHighlight(proposal.id)}
                onBlur={() => onHighlight(null)}
              >
                <span className="proposal-name">
                  {index + 1}. {label(proposal)}
                </span>
                <button
                  type="button"
                  data-accept
                  aria-label={t("review.acceptBox", {
                    index: index + 1,
                    category: label(proposal),
                  })}
                  onClick={() => resolve("accept", proposal)}
                >
                  {t("review.accept")}
                </button>
                <button
                  type="button"
                  aria-label={t("review.dismissBox", {
                    index: index + 1,
                    category: label(proposal),
                  })}
                  onClick={() => resolve("dismiss", proposal)}
                >
                  {t("review.dismiss")}
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <button
              type="button"
              className="primary"
              onClick={() => resolveAll("accept")}
            >
              {t("review.acceptAll")}
            </button>
            <button type="button" onClick={() => resolveAll("dismiss")}>
              {t("review.dismissAll")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
