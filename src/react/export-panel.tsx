import { useId, useState } from "react";
import type { Operation } from "../core/cover/types";
import { downloadBlob, type ExportFormat, exportImage } from "../export/export";
import { isEffect } from "../ui/operations";
import { useTranslation } from "./i18n";
import type { MessageKey } from "./i18n-core";

interface ExportPanelProps {
  bitmap: ImageBitmap;
  name: string;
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
  bitmap,
  name,
  operations,
  pending,
  detecting,
  incomplete,
}: ExportPanelProps) {
  const { t } = useTranslation();
  const id = useId();
  const [format, setFormat] = useState<ExportFormat>("png");
  const [confirmed, setConfirmed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState({ bitmap, operations, detecting, pending });

  // A review confirmed before detection ran or proposals changed does not cover what came after.
  if (
    seen.bitmap !== bitmap ||
    seen.operations !== operations ||
    seen.detecting !== detecting ||
    seen.pending !== pending
  ) {
    setSeen({ bitmap, operations, detecting, pending });
    setConfirmed(false);
    setFailed(false);
  }

  const hasEffect = operations.some((operation) => isEffect(operation.cover));
  const needsConfirmation = operations.length > 0;
  const canExport =
    !exporting &&
    pending === 0 &&
    !detecting &&
    (!needsConfirmation || confirmed);

  async function runExport() {
    if (!canExport) return;
    setExporting(true);
    setFailed(false);
    try {
      const { blob, fileName } = await exportImage(
        bitmap,
        name,
        operations,
        format,
      );
      downloadBlob(blob, fileName);
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }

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
      <p id={`${id}review-notice`} className="note">
        <strong>{`${t("export.reviewTitle")}.`}</strong>{" "}
        {t("export.reviewNotice")}
      </p>
      <div className="row">
        <label className="visually-hidden" htmlFor={`${id}export-format`}>
          {t("export.format")}
        </label>
        <select
          id={`${id}export-format`}
          value={format}
          onChange={(event) => setFormat(event.target.value as ExportFormat)}
        >
          {formats.map((value) => (
            <option key={value} value={value}>
              {t(formatLabels[value])}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="primary grow"
          aria-describedby={`${id}review-notice`}
          disabled={!canExport}
          onClick={() => void runExport()}
        >
          {exporting ? t("export.working") : t("export.button")}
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
      {failed && (
        <p className="error" role="alert">
          {t("export.error")}
        </p>
      )}
    </fieldset>
  );
}
