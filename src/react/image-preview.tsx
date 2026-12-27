import { useEffect, useRef } from "react";
import { renderToCanvas } from "../browser/render";
import type { Operation } from "../core/cover/types";
import { useTranslation } from "./i18n";

interface ImagePreviewProps {
  bitmap: ImageBitmap;
  operations: Operation[];
}

export function ImagePreview({ bitmap, operations }: ImagePreviewProps) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvas.current) renderToCanvas(canvas.current, bitmap, operations);
  }, [bitmap, operations]);

  return (
    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas handles its own arrow keys, which is what the application role announces
    <canvas
      ref={canvas}
      className="preview"
      tabIndex={0}
      role="application"
      aria-describedby="region-hint"
      aria-label={t("operations.canvas")}
    />
  );
}
