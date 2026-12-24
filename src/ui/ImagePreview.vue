<script setup lang="ts">
import { computed, ref, watchEffect } from "vue";
import { renderToCanvas } from "../browser/render";
import type { Operation, Region } from "../core/cover/types";
import { useTranslation } from "../i18n";
import {
  type Bounds,
  containsPoint,
  type Handle,
  hitTestHandle,
  MIN_REGION_SIZE,
  moveRegionBy,
  type Point,
  regionFromPoints,
  resizeRegionFromHandle,
} from "./operations";
import type { Proposal } from "./proposals";

const props = defineProps<{
  bitmap: ImageBitmap;
  operations: Operation[];
  selectedId: number | null;
  proposals: Proposal[];
  activeProposalId: number | null;
}>();

const emit = defineEmits<{
  add: [region: Region];
  select: [id: number | null];
  move: [id: number, dx: number, dy: number, nudge?: boolean];
  resize: [id: number, handle: Handle, point: Point, nudge?: boolean];
}>();

const { t } = useTranslation();
const canvas = ref<HTMLCanvasElement | null>(null);

type Gesture =
  | { kind: "draw"; start: Point; current: Point }
  | { kind: "move"; id: number; start: Point; current: Point; origin: Region }
  | {
      kind: "resize";
      id: number;
      handle: Handle;
      current: Point;
      origin: Region;
    };

interface Preview {
  id: number | null;
  region: Region;
}

const HANDLE_TOLERANCE = 8;

const gesture = ref<Gesture | null>(null);

const bounds = computed<Bounds>(() => ({
  width: props.bitmap.width,
  height: props.bitmap.height,
}));

const preview = computed<Preview | null>(() => {
  const active = gesture.value;
  if (!active) return null;
  if (active.kind === "draw") {
    return {
      id: null,
      region: regionFromPoints(active.start, active.current, bounds.value),
    };
  }
  if (active.kind === "move") {
    return {
      id: active.id,
      region: moveRegionBy(
        active.origin,
        active.current.x - active.start.x,
        active.current.y - active.start.y,
        bounds.value,
      ),
    };
  }
  return {
    id: active.id,
    region: resizeRegionFromHandle(
      active.origin,
      active.handle,
      active.current,
      bounds.value,
    ),
  };
});

function toImage(event: PointerEvent): Point {
  const element = canvas.value;
  if (!element) return { x: 0, y: 0 };
  const rect = element.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * element.width) / rect.width,
    y: ((event.clientY - rect.top) * element.height) / rect.height,
  };
}

function toleranceInImage(): number {
  const element = canvas.value;
  if (!element) return HANDLE_TOLERANCE;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0) return HANDLE_TOLERANCE;
  return (HANDLE_TOLERANCE * element.width) / rect.width;
}

function onPointerDown(event: PointerEvent) {
  const element = canvas.value;
  if (!element) return;
  event.preventDefault();
  const point = toImage(event);

  const selected = props.operations.find(
    (operation) => operation.id === props.selectedId,
  );
  if (selected) {
    const handle = hitTestHandle(
      selected.region,
      point,
      toleranceInImage(),
    );
    if (handle) {
      element.setPointerCapture(event.pointerId);
      gesture.value = {
        kind: "resize",
        id: selected.id,
        handle,
        current: point,
        origin: selected.region,
      };
      return;
    }
  }

  const hit = [...props.operations]
    .reverse()
    .find((operation) => containsPoint(operation.region, point));
  if (hit) {
    emit("select", hit.id);
    element.setPointerCapture(event.pointerId);
    gesture.value = {
      kind: "move",
      id: hit.id,
      start: point,
      current: point,
      origin: hit.region,
    };
    return;
  }

  emit("select", null);
  element.setPointerCapture(event.pointerId);
  gesture.value = { kind: "draw", start: point, current: point };
}

function onPointerMove(event: PointerEvent) {
  const active = gesture.value;
  if (!active) return;
  gesture.value = { ...active, current: toImage(event) };
}

function onPointerUp(event: PointerEvent) {
  const active = gesture.value;
  if (!active) return;
  const point = toImage(event);
  gesture.value = null;
  const element = canvas.value;
  if (element?.hasPointerCapture(event.pointerId)) {
    element.releasePointerCapture(event.pointerId);
  }

  if (active.kind === "draw") {
    const drawn = regionFromPoints(active.start, point, bounds.value);
    if (
      drawn.width >= MIN_REGION_SIZE &&
      drawn.height >= MIN_REGION_SIZE
    ) {
      emit("add", drawn);
    }
    return;
  }
  if (active.kind === "move") {
    emit("move", active.id, point.x - active.start.x, point.y - active.start.y);
    return;
  }
  emit("resize", active.id, active.handle, point);
}

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function cycleSelection(direction: 1 | -1) {
  const { operations } = props;
  const current = operations.findIndex(
    (operation) => operation.id === props.selectedId,
  );
  const next =
    current === -1
      ? direction === 1
        ? 0
        : operations.length - 1
      : (current + direction + operations.length) % operations.length;
  emit("select", operations[next]?.id ?? null);
}

// Arrows move the selected region (Shift: coarse step), Alt+arrows resize it from the bottom-right corner.
function onKeydown(event: KeyboardEvent) {
  // AltGr reports Ctrl+Alt on some layouts, and [ and ] need it there.
  const altGraph = event.getModifierState("AltGraph");
  if (gesture.value || event.metaKey || (event.ctrlKey && !altGraph)) return;
  if (event.key === "[" || event.key === "]") {
    event.preventDefault();
    cycleSelection(event.key === "]" ? 1 : -1);
    return;
  }
  const arrow = ARROWS[event.key];
  if (!arrow) return;
  const selected = props.operations.find(
    (operation) => operation.id === props.selectedId,
  );
  // Alt plus Left or Right is the browser's history shortcut; keep it unless a region uses it.
  if (!selected) {
    if (!event.altKey) event.preventDefault();
    return;
  }
  event.preventDefault();
  const step = event.shiftKey
    ? Math.ceil(Math.max(props.bitmap.width, props.bitmap.height) / 100)
    : 1;
  const dx = arrow.x * step;
  const dy = arrow.y * step;
  if (!event.altKey) {
    emit("move", selected.id, dx, dy, true);
    return;
  }
  const { x, y, width, height } = selected.region;
  const nextWidth = dx === 0 ? width : Math.max(MIN_REGION_SIZE, width + dx);
  const nextHeight = dy === 0 ? height : Math.max(MIN_REGION_SIZE, height + dy);
  emit(
    "resize",
    selected.id,
    "se",
    { x: x + nextWidth, y: y + nextHeight },
    true,
  );
}

function focus() {
  canvas.value?.focus();
}

defineExpose({ focus });

function drawRegion(
  context: CanvasRenderingContext2D,
  region: Region,
  selected: boolean,
  width: number,
  fill: boolean,
) {
  const lineWidth = Math.max(1, Math.round(width / 300));
  const handleSize = Math.max(4, Math.round(width / 150));

  if (fill) {
    context.fillStyle = selected
      ? "rgba(255, 45, 85, 0.18)"
      : "rgba(0, 0, 0, 0.28)";
    context.fillRect(region.x, region.y, region.width, region.height);
  }

  context.lineWidth = lineWidth;
  context.strokeStyle = selected ? "#ff2d55" : "#00e5ff";
  context.setLineDash(selected ? [] : [6, 4]);
  context.strokeRect(region.x, region.y, region.width, region.height);
  context.setLineDash([]);

  if (!selected) return;
  context.fillStyle = "#ffffff";
  context.strokeStyle = "#000000";
  const corners: Point[] = [
    { x: region.x, y: region.y },
    { x: region.x + region.width, y: region.y },
    { x: region.x, y: region.y + region.height },
    { x: region.x + region.width, y: region.y + region.height },
  ];
  for (const corner of corners) {
    context.fillRect(
      corner.x - handleSize / 2,
      corner.y - handleSize / 2,
      handleSize,
      handleSize,
    );
    context.strokeRect(
      corner.x - handleSize / 2,
      corner.y - handleSize / 2,
      handleSize,
      handleSize,
    );
  }
}

// Pending boxes are not covered yet: amber with a dark dashed edge and a number, unlike the
// cyan outline of a region that is.
function drawProposal(
  context: CanvasRenderingContext2D,
  region: Region,
  number: number,
  active: boolean,
  width: number,
) {
  const lineWidth = Math.max(1, Math.round(width / 300)) * (active ? 2 : 1);
  context.fillStyle = active
    ? "rgba(255, 179, 0, 0.5)"
    : "rgba(255, 179, 0, 0.28)";
  context.fillRect(region.x, region.y, region.width, region.height);
  context.lineWidth = lineWidth;
  context.strokeStyle = "#ffb300";
  context.strokeRect(region.x, region.y, region.width, region.height);
  context.strokeStyle = "#000000";
  context.setLineDash([6, 4]);
  context.strokeRect(region.x, region.y, region.width, region.height);
  context.setLineDash([]);

  const size = Math.max(12, Math.round(width / 60));
  context.font = `bold ${size}px system-ui, sans-serif`;
  context.textBaseline = "middle";
  const text = String(number);
  const badgeWidth = context.measureText(text).width + size * 0.6;
  const top = Math.max(0, region.y - size);
  context.fillStyle = "#ffb300";
  context.fillRect(region.x, top, badgeWidth, size);
  context.fillStyle = "#000000";
  context.fillText(text, region.x + size * 0.3, top + size / 2);
}

function draw() {
  const element = canvas.value;
  if (!element) return;
  const active = preview.value;
  const operations =
    active && active.id !== null
      ? props.operations.map((operation) =>
          operation.id === active.id
            ? { ...operation, region: active.region }
            : operation,
        )
      : props.operations;
  const context = renderToCanvas(element, props.bitmap, operations);

  for (const operation of props.operations) {
    const region =
      active?.id === operation.id ? active.region : operation.region;
    drawRegion(
      context,
      region,
      operation.id === props.selectedId,
      element.width,
      false,
    );
  }
  props.proposals.forEach((proposal, index) => {
    drawProposal(
      context,
      proposal.region,
      index + 1,
      proposal.id === props.activeProposalId,
      element.width,
    );
  });
  if (active?.id === null) {
    drawRegion(context, active.region, true, element.width, true);
  }
}

watchEffect(draw);
</script>

<template>
  <!-- biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas handles its own arrow keys, which is what the application role announces -->
  <canvas
    ref="canvas"
    class="preview"
    tabindex="0"
    role="application"
    aria-describedby="region-hint"
    :aria-label="t('operations.canvas')"
    @keydown="onKeydown"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  />
</template>
