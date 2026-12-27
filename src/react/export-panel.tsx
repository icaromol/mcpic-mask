import { useState } from "react";
import type { Operation } from "../core/cover/types";
import type { ExportFormat } from "../export/export";
import { isEffect } from "../ui/operations";
import { useTranslation } from "./i18n";
import type { MessageKey } from "./i18n-core";

interface ExportPanelProps {
  operations: Operation[];
  pending: number;
  detecting: boolean;
  incomplete: boolean;
}

const formats: ExportFormat[] = ["png", "jpeg", "webp"];
const formatLabels: Record<ExportFormat, MessageKey> = {
  png: "export.formats.png",
  jpeg: "export.formats.jpeg",
  webp: "export.formats.webp",
};

export function ExportPanel({
  operations,
  pending,
  detecting,
  incomplete,
}: ExportPanelProps) {
  const { t } = useTranslation();
  const [confirmed, setConfirmed] = useState(false);

  const hasEffect = operations.some((operation) => isEffect(operation.cover));
  const needsConfirmation = operations.length > 0;
  const canExport =
    pending === 0 && !detecting && (!needsConfirmation || confirmed);

  let status = (
    <p className="notice" role="status">
      {t("export.nothingCovered")}
    </p>
  );
  if (detecting) {
    status = (
      <p className="notice" role="status">
        {t("export.detecting")}
      </p>
    );
  } else if (pending > 0) {
    status = (
      <p className="notice" role="status">
        {t("export.pending", { count: pending })}
      </p>
    );
  } else if (needsConfirmation) {
    status = (
      <label className="confirm">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        <span>{t("export.confirm")}</span>
      </label>
    );
  }

  return (
    <fieldset className="group">
      <legend>{t("export.title")}</legend>
      <p id="review-notice" className="note">
        <strong>{t("export.reviewTitle")}.</strong> {t("export.reviewNotice")}
      </p>
      <div className="row">
        <label className="visually-hidden" htmlFor="export-format">
          {t("export.format")}
        </label>
        <select id="export-format" defaultValue="png">
          {formats.map((value) => (
            <option key={value} value={value}>
              {t(formatLabels[value])}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="primary grow"
          aria-describedby="review-notice"
          disabled={!canExport}
        >
          {t("export.button")}
        </button>
      </div>
      {hasEffect && (
        <p className="note" role="note">
          {t("cover.notRedaction")}
        </p>
      )}
      {status}
      {incomplete && (
        <p className="notice" role="status">
          {t("export.incomplete")}
        </p>
      )}
    </fieldset>
  );
}
