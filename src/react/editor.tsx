import { useState } from "react";
import { DEFAULT_STRENGTH } from "../core/cover/effects";
import type { LoadedImage } from "../input/load-image";
import {
  BULLETS,
  createOperationsState,
  DEFAULT_COVER,
} from "../ui/operations";
import type { Proposal } from "../ui/proposals";
import { CoverPanel } from "./cover-panel";
import { DetectPanel } from "./detect-panel";
import { ExportPanel } from "./export-panel";
import { useTranslation } from "./i18n";
import { ImageInput } from "./image-input";
import { ImagePreview } from "./image-preview";

const operations = createOperationsState();
const proposals: Proposal[] = [];

export function Editor({ initial }: { initial: LoadedImage }) {
  const { t } = useTranslation();
  const [image, setImage] = useState(initial);
  const [dragging, setDragging] = useState(false);

  function onLoad(loaded: LoadedImage) {
    image.bitmap.close();
    setImage(loaded);
  }

  return (
    <div className="layout editing wrap">
      <aside className="controls">
        <fieldset className="group">
          <legend>{t("editor.image")}</legend>
          <ImageInput compact onLoad={onLoad} onDragging={setDragging} />
        </fieldset>
        <DetectPanel proposals={proposals} />
        <fieldset className="group">
          <legend>{t("editor.regions")}</legend>
          <button type="button">{t("operations.add")}</button>
          <div className="row">
            <button type="button" disabled>
              {t("operations.undo")}
            </button>
            <button type="button" disabled>
              {t("operations.redo")}
            </button>
          </div>
          <button type="button" disabled>
            {t("operations.delete")}
          </button>
          <p className="count">
            {t("operations.count", { count: operations.operations.length })}
          </p>
          <p id="region-hint" className="hint">
            {t("operations.hint")}
          </p>
          <p
            className="visually-hidden"
            role="status"
            data-testid="selection"
          />
        </fieldset>
        <CoverPanel
          type={DEFAULT_COVER.type}
          color={DEFAULT_COVER.color}
          label={t("cover.defaultLabel")}
          replacement={BULLETS}
          strength={DEFAULT_STRENGTH}
          textDropped={false}
          regionCount={operations.operations.length}
        />
        <ExportPanel
          operations={operations.operations}
          pending={proposals.length}
          detecting={false}
          incomplete={false}
        />
      </aside>
      <main className="stage">
        <figure>
          <ImagePreview
            bitmap={image.bitmap}
            operations={operations.operations}
          />
          <figcaption>{image.name}</figcaption>
        </figure>
      </main>
      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          {t("input.dropOverlay")}
        </div>
      )}
    </div>
  );
}
