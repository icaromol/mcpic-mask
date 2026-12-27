import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { canvasText } from "../browser/render";
import { textFontSize } from "../core/cover/cover";
import { DEFAULT_STRENGTH } from "../core/cover/effects";
import type { Cover, CoverType, Region } from "../core/cover/types";
import { TOGGLES, type Toggle, toggleOf } from "../core/detect/categories";
import type { Found } from "../core/detect/find";
import type { LoadedImage } from "../input/load-image";
import {
  addOperation,
  applyNudge,
  BULLETS,
  blurCover,
  canRedo,
  canUndo,
  createOperationsState,
  DEFAULT_COVER,
  deleteOperation,
  type Handle,
  hatchCover,
  labelCover,
  MIN_REGION_SIZE,
  moveOperation,
  type Nudge,
  type NudgeKind,
  type OperationsState,
  type Point,
  pixelateCover,
  redo,
  replaceCover,
  resizeOperation,
  setAllCovers,
  setCover,
  solidCover,
  undo,
} from "../ui/operations";
import { addOperations, isCovered, type Proposal } from "../ui/proposals";
import { CoverPanel } from "./cover-panel";
import { DetectPanel } from "./detect-panel";
import { ExportPanel } from "./export-panel";
import { defaultLabels, useTranslation } from "./i18n";
import { ImageInput } from "./image-input";
import { ImagePreview, type ImagePreviewHandle } from "./image-preview";

interface CoverSettings {
  type: CoverType;
  color: string;
  label: string;
  replacement: string;
  strength: number;
}

function coverOf({
  type,
  color,
  label,
  replacement,
  strength,
}: CoverSettings): Cover {
  switch (type) {
    case "label":
      return labelCover(color, label);
    case "hatch":
      return hatchCover(color);
    case "replace":
      return replaceCover(color, replacement);
    case "pixelate":
      return pixelateCover(strength);
    case "blur":
      return blurCover(strength);
    default:
      return solidCover(color);
  }
}

const NON_TEXT_INPUTS = new Set(["radio", "checkbox", "color", "range"]);

function isEditable(target: EventTarget | null, narrow = false): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    narrow &&
    target instanceof HTMLInputElement &&
    NON_TEXT_INPUTS.has(target.type)
  ) {
    return false;
  }
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export function Editor({ initial }: { initial: LoadedImage }) {
  const { t } = useTranslation();
  const [image, setImage] = useState(initial);
  const [state, setState] = useState<OperationsState>(createOperationsState);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [coverType, setCoverType] = useState<CoverType>(DEFAULT_COVER.type);
  const [coverColor, setCoverColor] = useState(DEFAULT_COVER.color);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [activeProposalId, setActiveProposalId] = useState<number | null>(null);
  const [enabledKinds, setEnabledKinds] = useState<Toggle[]>([...TOGGLES]);
  const [detecting, setDetecting] = useState(false);
  // Null until the user types, so the default follows the language.
  const [typedLabel, setTypedLabel] = useState<string | null>(null);
  const [replacement, setReplacement] = useState(BULLETS);
  const [strength, setStrength] = useState(DEFAULT_STRENGTH);
  const [detectionIncomplete, setDetectionIncomplete] = useState(false);
  const [dragging, setDragging] = useState(false);
  const preview = useRef<ImagePreviewHandle>(null);
  const lastNudge = useRef<Nudge | null>(null);
  const nextProposalId = useRef(1);
  const live = useRef({ image, state });

  useLayoutEffect(() => {
    live.current = { image, state };
  });

  const { operations } = state;
  const coverLabel = typedLabel ?? t("cover.defaultLabel");
  const selectedIndex = operations.findIndex(
    (operation) => operation.id === selectedId,
  );
  const selected = operations[selectedIndex];
  const selectedCover = selected?.cover;
  const textDropped =
    selected !== undefined &&
    (selectedCover?.type === "label" || selectedCover?.type === "replace") &&
    selectedCover.text.trim() !== "" &&
    textFontSize(selectedCover, selected.region, canvasText.measure) === 0;

  const settings: CoverSettings = {
    type: coverType,
    color: coverColor,
    label: coverLabel,
    replacement,
    strength,
  };

  // The panel shows the cover of the selected region, so choosing it again can change that region.
  const [shownCover, setShownCover] = useState(selectedCover);
  if (selectedCover !== shownCover) {
    setShownCover(selectedCover);
    if (selectedCover) {
      setCoverType(selectedCover.type);
      if ("color" in selectedCover) setCoverColor(selectedCover.color);
      if ("strength" in selectedCover) setStrength(selectedCover.strength);
      if (selectedCover.type === "label") {
        setTypedLabel(
          defaultLabels().includes(selectedCover.text)
            ? null
            : selectedCover.text,
        );
      }
      if (selectedCover.type === "replace") setReplacement(selectedCover.text);
    }
  }

  // Boxes of a kind that is switched off leave the list; switching it on needs a new search.
  function changeKinds(kinds: Toggle[]) {
    setEnabledKinds(kinds);
    const kept = proposals.filter((item) => {
      const toggle = toggleOf(item.category);
      return toggle === null || kinds.includes(toggle);
    });
    if (kept.length === proposals.length) return;
    setProposals(kept);
    setActiveProposalId(null);
  }

  function onLoad(loaded: LoadedImage) {
    image.bitmap.close();
    setImage(loaded);
    setState(createOperationsState());
    setSelectedId(null);
    setProposals([]);
    setActiveProposalId(null);
    setDetecting(false);
    setDetectionIncomplete(false);
    lastNudge.current = null;
  }

  function onAdd(region: Region) {
    const next = addOperation(state, region, coverOf(settings));
    setState(next);
    setSelectedId(next.operations.at(-1)?.id ?? null);
    lastNudge.current = null;
  }

  // Runs after the search has finished, so it reads the latest state, not the one it started in.
  const onFound = useCallback((found: Found[], bitmap: ImageBitmap): number => {
    if (bitmap !== live.current.image.bitmap) return 0;
    const covers = live.current.state.operations.map((item) => item.region);
    const proposed = found
      .filter((item) => !isCovered(item.box, covers))
      .map((item) => ({
        id: nextProposalId.current++,
        category: item.category,
        region: item.box,
      }));
    setProposals(proposed);
    setActiveProposalId(null);
    return proposed.length;
  }, []);

  function acceptProposal(id: number) {
    const proposal = proposals.find((item) => item.id === id);
    if (!proposal) return;
    setState(addOperation(state, proposal.region, coverOf(settings)));
    setProposals(proposals.filter((item) => item.id !== id));
    lastNudge.current = null;
  }

  function dismissProposal(id: number) {
    setProposals(proposals.filter((item) => item.id !== id));
  }

  function acceptAllProposals() {
    setState(
      addOperations(
        state,
        proposals.map((item) => item.region),
        coverOf(settings),
      ),
    );
    setProposals([]);
    lastNudge.current = null;
  }

  function addCentered() {
    const { width, height } = image.bitmap;
    const w = Math.min(width, Math.max(MIN_REGION_SIZE, Math.round(width / 5)));
    const h = Math.min(
      height,
      Math.max(MIN_REGION_SIZE, Math.round(height / 5)),
    );
    if (w < MIN_REGION_SIZE || h < MIN_REGION_SIZE) return;
    onAdd({
      x: Math.round((width - w) / 2),
      y: Math.round((height - h) / 2),
      width: w,
      height: h,
    });
    preview.current?.focus();
  }

  function edit(
    id: number,
    nudge: NudgeKind | null,
    change: (state: OperationsState, bounds: ImageBitmap) => OperationsState,
  ) {
    const after = change(state, image.bitmap);
    if (nudge) {
      const result = applyNudge(
        state,
        after,
        id,
        nudge,
        lastNudge.current,
        performance.now(),
      );
      setState(result.state);
      lastNudge.current = result.nudge;
      return;
    }
    setState(after);
    if (after !== state) lastNudge.current = null;
  }

  function onMove(id: number, dx: number, dy: number, nudge = false) {
    edit(id, nudge ? "move" : null, (current, bounds) =>
      moveOperation(current, id, dx, dy, bounds),
    );
  }

  function onResize(id: number, handle: Handle, point: Point, nudge = false) {
    edit(id, nudge ? "resize" : null, (current, bounds) =>
      resizeOperation(current, id, handle, point, bounds),
    );
  }

  function applyCover(next: CoverSettings, nudge: NudgeKind | null = null) {
    if (selectedId === null) return;
    edit(selectedId, nudge, (current) =>
      setCover(current, selectedId, coverOf(next)),
    );
  }

  function chooseType(type: CoverType) {
    setCoverType(type);
    applyCover({ ...settings, type });
  }

  function chooseColor(color: string) {
    setCoverColor(color);
    applyCover({ ...settings, color });
  }

  // Typing in one burst on one region shares an undo entry.
  function changeLabel(text: string) {
    setTypedLabel(text);
    applyCover({ ...settings, label: text }, "label");
  }

  function chooseReplacement(text: string) {
    setReplacement(text);
    applyCover({ ...settings, replacement: text });
  }

  // Typing in one burst on one region shares an undo entry.
  function changeReplacement(text: string) {
    setReplacement(text);
    applyCover({ ...settings, replacement: text }, "replace");
  }

  // Dragging the slider on one region shares an undo entry.
  function changeStrength(value: number) {
    setStrength(value);
    applyCover({ ...settings, strength: value }, "strength");
  }

  function applyToAll() {
    setState(setAllCovers(state, coverOf(settings)));
    lastNudge.current = null;
  }

  // Select the region an undo or redo brought back; drop the selection if its region is gone.
  function restoreSelection(next: OperationsState) {
    const known = new Set(operations.map((item) => item.id));
    const restored = next.operations.find((item) => !known.has(item.id));
    setState(next);
    lastNudge.current = null;
    if (restored) setSelectedId(restored.id);
    else if (!next.operations.some((item) => item.id === selectedId)) {
      setSelectedId(null);
    }
  }

  const doUndo = () => restoreSelection(undo(state));
  const doRedo = () => restoreSelection(redo(state));

  function deleteSelected() {
    if (selectedId === null) return;
    setState(deleteOperation(state, selectedId));
    setSelectedId(null);
    lastNudge.current = null;
  }

  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === "z") {
        if (isEditable(event.target, true)) return;
        event.preventDefault();
        if (event.shiftKey) doRedo();
        else doUndo();
        return;
      }
      if (
        !modifier &&
        (event.key === "Delete" || event.key === "Backspace") &&
        selectedId !== null &&
        !isEditable(event.target)
      ) {
        event.preventDefault();
        deleteSelected();
      }
    }
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  });

  return (
    <div className="layout editing wrap">
      <aside className="controls">
        <fieldset className="group">
          <legend>{t("editor.image")}</legend>
          <ImageInput compact onLoad={onLoad} onDragging={setDragging} />
        </fieldset>
        <DetectPanel
          bitmap={image.bitmap}
          proposals={proposals}
          enabled={enabledKinds}
          onEnabledChange={changeKinds}
          onRunning={setDetecting}
          onIncomplete={setDetectionIncomplete}
          onFound={onFound}
          onAccept={acceptProposal}
          onDismiss={dismissProposal}
          onAcceptAll={acceptAllProposals}
          onDismissAll={() => setProposals([])}
          onHighlight={setActiveProposalId}
        />
        <fieldset className="group">
          <legend>{t("editor.regions")}</legend>
          <button type="button" onClick={addCentered}>
            {t("operations.add")}
          </button>
          <div className="row">
            <button type="button" disabled={!canUndo(state)} onClick={doUndo}>
              {t("operations.undo")}
            </button>
            <button type="button" disabled={!canRedo(state)} onClick={doRedo}>
              {t("operations.redo")}
            </button>
          </div>
          <button
            type="button"
            disabled={selectedId === null}
            onClick={deleteSelected}
          >
            {t("operations.delete")}
          </button>
          <p className="count">
            {t("operations.count", { count: operations.length })}
          </p>
          <p id="region-hint" className="hint">
            {t("operations.hint")}
          </p>
          <p className="visually-hidden" role="status" data-testid="selection">
            {selectedIndex >= 0
              ? t("operations.selected", {
                  index: selectedIndex + 1,
                  total: operations.length,
                })
              : ""}
          </p>
        </fieldset>
        <CoverPanel
          type={coverType}
          color={coverColor}
          label={coverLabel}
          replacement={replacement}
          strength={strength}
          textDropped={textDropped}
          regionCount={operations.length}
          onChooseType={chooseType}
          onChoose={chooseColor}
          onChangeLabel={changeLabel}
          onChooseReplacement={chooseReplacement}
          onChangeReplacement={changeReplacement}
          onChangeStrength={changeStrength}
          onApplyAll={applyToAll}
        />
        <ExportPanel
          bitmap={image.bitmap}
          name={image.name}
          operations={operations}
          pending={proposals.length}
          detecting={detecting}
          incomplete={detectionIncomplete}
        />
      </aside>
      <main className="stage">
        <figure>
          <ImagePreview
            ref={preview}
            bitmap={image.bitmap}
            operations={operations}
            selectedId={selectedId}
            proposals={proposals}
            activeProposalId={activeProposalId}
            onAdd={onAdd}
            onSelect={setSelectedId}
            onMove={onMove}
            onResize={onResize}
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
