<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { canvasText } from "../browser/render";
import { textFontSize } from "../core/cover/cover";
import { DEFAULT_STRENGTH } from "../core/cover/effects";
import type { Cover, CoverType, Region } from "../core/cover/types";
import { TOGGLES, type Toggle, toggleOf } from "../core/detect/categories";
import type { Found } from "../core/detect/find";
import { defaultLabels, useTranslation } from "../i18n";
import type { LoadedImage } from "../input/load-image";
import CoverPanel from "./CoverPanel.vue";
import DetectPanel from "./DetectPanel.vue";
import ExportPanel from "./ExportPanel.vue";
import ImageInput from "./ImageInput.vue";
import ImagePreview from "./ImagePreview.vue";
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
} from "./operations";
import { addOperations, isCovered, type Proposal } from "./proposals";

const props = defineProps<{ initial: LoadedImage }>();

const { t } = useTranslation();
const image = ref<LoadedImage>(props.initial);
const operations = ref<OperationsState>(createOperationsState());
const selectedId = ref<number | null>(null);
const coverType = ref<CoverType>(DEFAULT_COVER.type);
const coverColor = ref(DEFAULT_COVER.color);
const proposals = ref<Proposal[]>([]);
const activeProposalId = ref<number | null>(null);
const enabledKinds = ref<Toggle[]>([...TOGGLES]);
const detecting = ref(false);
// Null until the user types, so the default follows the language.
const typedLabel = ref<string | null>(null);
const coverLabel = computed(
  () => typedLabel.value ?? t("cover.defaultLabel"),
);
const replacement = ref(BULLETS);
const strength = ref(DEFAULT_STRENGTH);
const detectionIncomplete = ref(false);
const dragging = ref(false);
const textDropped = computed(() => {
  const operation = operations.value.operations.find(
    (item) => item.id === selectedId.value,
  );
  const cover = operation?.cover;
  if (!operation || (cover?.type !== "label" && cover?.type !== "replace")) {
    return false;
  }
  return (
    cover.text.trim() !== "" &&
    textFontSize(cover, operation.region, canvasText.measure) === 0
  );
});
const preview = ref<InstanceType<typeof ImagePreview> | null>(null);

const canUndoState = computed(() => canUndo(operations.value));
const canRedoState = computed(() => canRedo(operations.value));
const selectedIndex = computed(() =>
  operations.value.operations.findIndex(
    (operation) => operation.id === selectedId.value,
  ),
);

// The panel shows the cover of the selected region, so choosing it again can change that region.
const selectedCover = computed(
  () =>
    operations.value.operations.find(
      (operation) => operation.id === selectedId.value,
    )?.cover,
);
watch(selectedCover, (cover) => {
  if (!cover) return;
  coverType.value = cover.type;
  if ("color" in cover) coverColor.value = cover.color;
  if ("strength" in cover) strength.value = cover.strength;
  if (cover.type === "label") {
    typedLabel.value = defaultLabels().includes(cover.text) ? null : cover.text;
  }
  if (cover.type === "replace") replacement.value = cover.text;
});

function currentCover(): Cover {
  switch (coverType.value) {
    case "label":
      return labelCover(coverColor.value, coverLabel.value);
    case "hatch":
      return hatchCover(coverColor.value);
    case "replace":
      return replaceCover(coverColor.value, replacement.value);
    case "pixelate":
      return pixelateCover(strength.value);
    case "blur":
      return blurCover(strength.value);
    default:
      return solidCover(coverColor.value);
  }
}

// Boxes of a kind that is switched off leave the list; switching it on needs a new search.
watch(enabledKinds, (kinds) => {
  const kept = proposals.value.filter((item) => {
    const toggle = toggleOf(item.category);
    return toggle === null || kinds.includes(toggle);
  });
  if (kept.length === proposals.value.length) return;
  proposals.value = kept;
  activeProposalId.value = null;
});

let lastNudge: Nudge | null = null;
let nextProposalId = 1;

function onLoad(loaded: LoadedImage) {
  image.value.bitmap.close();
  image.value = loaded;
  operations.value = createOperationsState();
  selectedId.value = null;
  proposals.value = [];
  activeProposalId.value = null;
  detecting.value = false;
  detectionIncomplete.value = false;
  lastNudge = null;
}

function onAdd(region: Region) {
  operations.value = addOperation(operations.value, region, currentCover());
  selectedId.value = operations.value.operations.at(-1)?.id ?? null;
  lastNudge = null;
}

function onFound(found: Found[], bitmap: ImageBitmap) {
  if (bitmap !== image.value.bitmap) return;
  const covers = operations.value.operations.map((item) => item.region);
  proposals.value = found
    .filter((item) => !isCovered(item.box, covers))
    .map((item) => ({
      id: nextProposalId++,
      category: item.category,
      region: item.box,
    }));
  activeProposalId.value = null;
}

function acceptProposal(id: number) {
  const proposal = proposals.value.find((item) => item.id === id);
  if (!proposal) return;
  operations.value = addOperation(
    operations.value,
    proposal.region,
    currentCover(),
  );
  proposals.value = proposals.value.filter((item) => item.id !== id);
  lastNudge = null;
}

function dismissProposal(id: number) {
  proposals.value = proposals.value.filter((item) => item.id !== id);
}

function acceptAllProposals() {
  operations.value = addOperations(
    operations.value,
    proposals.value.map((item) => item.region),
    currentCover(),
  );
  proposals.value = [];
  lastNudge = null;
}

function addCentered() {
  const { width, height } = image.value.bitmap;
  const w = Math.min(width, Math.max(MIN_REGION_SIZE, Math.round(width / 5)));
  const h = Math.min(height, Math.max(MIN_REGION_SIZE, Math.round(height / 5)));
  if (w < MIN_REGION_SIZE || h < MIN_REGION_SIZE) return;
  onAdd({
    x: Math.round((width - w) / 2),
    y: Math.round((height - h) / 2),
    width: w,
    height: h,
  });
  preview.value?.focus();
}

function edit(
  id: number,
  nudge: NudgeKind | null,
  change: (state: OperationsState, bounds: ImageBitmap) => OperationsState,
) {
  const before = operations.value;
  const after = change(before, image.value.bitmap);
  if (nudge) {
    const result = applyNudge(
      before,
      after,
      id,
      nudge,
      lastNudge,
      performance.now(),
    );
    operations.value = result.state;
    lastNudge = result.nudge;
    return;
  }
  operations.value = after;
  if (after !== before) lastNudge = null;
}

function onMove(id: number, dx: number, dy: number, nudge = false) {
  edit(id, nudge ? "move" : null, (state, bounds) => moveOperation(state, id, dx, dy, bounds));
}

function onResize(id: number, handle: Handle, point: Point, nudge = false) {
  edit(id, nudge ? "resize" : null, (state, bounds) =>
    resizeOperation(state, id, handle, point, bounds),
  );
}

function applyCover(nudge: NudgeKind | null = null) {
  const id = selectedId.value;
  if (id === null) return;
  edit(id, nudge, (state) => setCover(state, id, currentCover()));
}

function chooseType(type: CoverType) {
  coverType.value = type;
  applyCover();
}

function chooseColor(color: string) {
  coverColor.value = color;
  applyCover();
}

// Typing in one burst on one region shares an undo entry.
function changeLabel(text: string) {
  typedLabel.value = text;
  applyCover("label");
}

function chooseReplacement(text: string) {
  replacement.value = text;
  applyCover();
}

// Typing in one burst on one region shares an undo entry.
function changeReplacement(text: string) {
  replacement.value = text;
  applyCover("replace");
}

// Dragging the slider on one region shares an undo entry.
function changeStrength(value: number) {
  strength.value = value;
  applyCover("strength");
}

function applyToAll() {
  operations.value = setAllCovers(operations.value, currentCover());
  lastNudge = null;
}

function doUndo() {
  restoreSelection(undo(operations.value));
}

function doRedo() {
  restoreSelection(redo(operations.value));
}

// Select the region an undo or redo brought back; drop the selection if its region is gone.
function restoreSelection(next: OperationsState) {
  const known = new Set(operations.value.operations.map((item) => item.id));
  const restored = next.operations.find((item) => !known.has(item.id));
  operations.value = next;
  lastNudge = null;
  if (restored) selectedId.value = restored.id;
  else if (!next.operations.some((item) => item.id === selectedId.value)) {
    selectedId.value = null;
  }
}

function deleteSelected() {
  const id = selectedId.value;
  if (id === null) return;
  operations.value = deleteOperation(operations.value, id);
  selectedId.value = null;
  lastNudge = null;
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
    selectedId.value !== null &&
    !isEditable(event.target)
  ) {
    event.preventDefault();
    deleteSelected();
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div class="layout editing wrap">
    <aside class="controls">
      <fieldset class="group">
        <legend>{{ t("editor.image") }}</legend>
        <ImageInput compact @load="onLoad" @dragging="dragging = $event" />
      </fieldset>
      <DetectPanel
        v-model:enabled="enabledKinds"
        :bitmap="image.bitmap"
        :proposals="proposals"
        @running="detecting = $event"
        @incomplete="detectionIncomplete = $event"
        @found="onFound"
        @accept="acceptProposal"
        @dismiss="dismissProposal"
        @accept-all="acceptAllProposals"
        @dismiss-all="proposals = []"
        @highlight="activeProposalId = $event"
      />
      <fieldset class="group">
        <legend>{{ t("editor.regions") }}</legend>
        <button type="button" @click="addCentered">
          {{ t("operations.add") }}
        </button>
        <div class="row">
          <button type="button" :disabled="!canUndoState" @click="doUndo">
            {{ t("operations.undo") }}
          </button>
          <button type="button" :disabled="!canRedoState" @click="doRedo">
            {{ t("operations.redo") }}
          </button>
        </div>
        <button
          type="button"
          :disabled="selectedId === null"
          @click="deleteSelected"
        >
          {{ t("operations.delete") }}
        </button>
        <p class="count">
          {{ t("operations.count", { count: operations.operations.length }) }}
        </p>
        <p id="region-hint" class="hint">{{ t("operations.hint") }}</p>
        <p class="visually-hidden" role="status" data-testid="selection">
          {{
            selectedIndex >= 0
              ? t("operations.selected", {
                  index: selectedIndex + 1,
                  total: operations.operations.length,
                })
              : ""
          }}
        </p>
      </fieldset>
      <CoverPanel
        :type="coverType"
        :color="coverColor"
        :label="coverLabel"
        :replacement="replacement"
        :strength="strength"
        :text-dropped="textDropped"
        :region-count="operations.operations.length"
        @choose-type="chooseType"
        @choose="chooseColor"
        @change-label="changeLabel"
        @choose-replacement="chooseReplacement"
        @change-replacement="changeReplacement"
        @change-strength="changeStrength"
        @apply-all="applyToAll"
      />
      <ExportPanel
        :bitmap="image.bitmap"
        :name="image.name"
        :operations="operations.operations"
        :pending="proposals.length"
        :detecting="detecting"
        :incomplete="detectionIncomplete"
      />
    </aside>
    <main class="stage">
      <figure>
        <ImagePreview
          ref="preview"
          :bitmap="image.bitmap"
          :operations="operations.operations"
          :selected-id="selectedId"
          :proposals="proposals"
          :active-proposal-id="activeProposalId"
          @add="onAdd"
          @select="selectedId = $event"
          @move="onMove"
          @resize="onResize"
        />
        <figcaption>{{ image.name }}</figcaption>
      </figure>
    </main>
    <div v-if="dragging" class="drop-overlay" aria-hidden="true">
      {{ t("input.dropOverlay") }}
    </div>
  </div>
</template>
