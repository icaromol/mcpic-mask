import {
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { renderToCanvas } from "../browser/render";
import type { Operation, Region } from "../core/cover/types";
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
} from "../ui/operations";
import type { Proposal } from "../ui/proposals";
import { useTranslation } from "./i18n";

export interface ImagePreviewHandle {
  focus: () => void;
}

interface ImagePreviewProps {
  ref?: Ref<ImagePreviewHandle>;
  hintId: string;
  bitmap: ImageBitmap;
  operations: Operation[];
  selectedId: number | null;
  proposals: Proposal[];
  activeProposalId: number | null;
  onAdd: (region: Region) => void;
  onSelect: (id: number | null) => void;
  onMove: (id: number, dx: number, dy: number, nudge?: boolean) => void;
  onResize: (id: number, handle: Handle, point: Point, nudge?: boolean) => void;
}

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

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function previewOf(gesture: Gesture | null, bounds: Bounds): Preview | null {
  if (!gesture) return null;
  if (gesture.kind === "draw") {
    return {
      id: null,
      region: regionFromPoints(gesture.start, gesture.current, bounds),
    };
  }
  if (gesture.kind === "move") {
    return {
      id: gesture.id,
      region: moveRegionBy(
        gesture.origin,
        gesture.current.x - gesture.start.x,
        gesture.current.y - gesture.start.y,
        bounds,
      ),
    };
  }
  return {
    id: gesture.id,
    region: resizeRegionFromHandle(
      gesture.origin,
      gesture.handle,
      gesture.current,
      bounds,
    ),
  };
}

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

export function ImagePreview({
  ref,
  hintId,
  bitmap,
  operations,
  selectedId,
  proposals,
  activeProposalId,
  onAdd,
  onSelect,
  onMove,
  onResize,
}: ImagePreviewProps) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const [gesture, setGestureState] = useState<Gesture | null>(null);

  useImperativeHandle(ref, () => ({ focus: () => canvas.current?.focus() }));

  function setGesture(next: Gesture | null) {
    gestureRef.current = next;
    setGestureState(next);
  }

  const bounds: Bounds = { width: bitmap.width, height: bitmap.height };
  const selected = operations.find((operation) => operation.id === selectedId);

  function toImage(event: PointerEvent): Point {
    const element = canvas.current;
    if (!element) return { x: 0, y: 0 };
    const rect = element.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * element.width) / rect.width,
      y: ((event.clientY - rect.top) * element.height) / rect.height,
    };
  }

  function toleranceInImage(): number {
    const element = canvas.current;
    if (!element) return HANDLE_TOLERANCE;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0) return HANDLE_TOLERANCE;
    return (HANDLE_TOLERANCE * element.width) / rect.width;
  }

  function onPointerDown(event: PointerEvent) {
    const element = canvas.current;
    if (!element) return;
    event.preventDefault();
    // preventDefault keeps the click from focusing the canvas, and the shortcuts follow focus.
    element.focus({ preventScroll: true });
    const point = toImage(event);

    if (selected) {
      const handle = hitTestHandle(selected.region, point, toleranceInImage());
      if (handle) {
        element.setPointerCapture(event.pointerId);
        setGesture({
          kind: "resize",
          id: selected.id,
          handle,
          current: point,
          origin: selected.region,
        });
        return;
      }
    }

    const hit = [...operations]
      .reverse()
      .find((operation) => containsPoint(operation.region, point));
    if (hit) {
      onSelect(hit.id);
      element.setPointerCapture(event.pointerId);
      setGesture({
        kind: "move",
        id: hit.id,
        start: point,
        current: point,
        origin: hit.region,
      });
      return;
    }

    onSelect(null);
    element.setPointerCapture(event.pointerId);
    setGesture({ kind: "draw", start: point, current: point });
  }

  function onPointerMove(event: PointerEvent) {
    const active = gestureRef.current;
    if (!active) return;
    setGesture({ ...active, current: toImage(event) });
  }

  function onPointerUp(event: PointerEvent) {
    const active = gestureRef.current;
    if (!active) return;
    const point = toImage(event);
    setGesture(null);
    const element = canvas.current;
    if (element?.hasPointerCapture(event.pointerId)) {
      element.releasePointerCapture(event.pointerId);
    }

    if (active.kind === "draw") {
      const drawn = regionFromPoints(active.start, point, bounds);
      if (drawn.width >= MIN_REGION_SIZE && drawn.height >= MIN_REGION_SIZE) {
        onAdd(drawn);
      }
      return;
    }
    if (active.kind === "move") {
      onMove(active.id, point.x - active.start.x, point.y - active.start.y);
      return;
    }
    onResize(active.id, active.handle, point);
  }

  function cycleSelection(direction: 1 | -1) {
    const current = operations.findIndex(
      (operation) => operation.id === selectedId,
    );
    const next =
      current === -1
        ? direction === 1
          ? 0
          : operations.length - 1
        : (current + direction + operations.length) % operations.length;
    onSelect(operations[next]?.id ?? null);
  }

  // Arrows move the selected region (Shift: coarse step), Alt+arrows resize it from the bottom-right corner.
  function onKeyDown(event: KeyboardEvent) {
    // AltGr reports Ctrl+Alt on some layouts, and [ and ] need it there.
    const altGraph = event.getModifierState("AltGraph");
    if (gestureRef.current || event.metaKey || (event.ctrlKey && !altGraph)) {
      return;
    }
    if (event.key === "[" || event.key === "]") {
      event.preventDefault();
      cycleSelection(event.key === "]" ? 1 : -1);
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    // Alt plus Left or Right is the browser's history shortcut; keep it unless a region uses it.
    if (!selected) {
      if (!event.altKey) event.preventDefault();
      return;
    }
    event.preventDefault();
    const step = event.shiftKey
      ? Math.ceil(Math.max(bitmap.width, bitmap.height) / 100)
      : 1;
    const dx = arrow.x * step;
    const dy = arrow.y * step;
    if (!event.altKey) {
      onMove(selected.id, dx, dy, true);
      return;
    }
    const { x, y, width, height } = selected.region;
    const nextWidth = dx === 0 ? width : Math.max(MIN_REGION_SIZE, width + dx);
    const nextHeight =
      dy === 0 ? height : Math.max(MIN_REGION_SIZE, height + dy);
    onResize(selected.id, "se", { x: x + nextWidth, y: y + nextHeight }, true);
  }

  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const active = previewOf(gesture, {
      width: bitmap.width,
      height: bitmap.height,
    });
    const shown =
      active && active.id !== null
        ? operations.map((operation) =>
            operation.id === active.id
              ? { ...operation, region: active.region }
              : operation,
          )
        : operations;
    const context = renderToCanvas(element, bitmap, shown);

    for (const operation of operations) {
      const region =
        active?.id === operation.id ? active.region : operation.region;
      drawRegion(
        context,
        region,
        operation.id === selectedId,
        element.width,
        false,
      );
    }
    proposals.forEach((proposal, index) => {
      drawProposal(
        context,
        proposal.region,
        index + 1,
        proposal.id === activeProposalId,
        element.width,
      );
    });
    if (active?.id === null) {
      drawRegion(context, active.region, true, element.width, true);
    }
  }, [bitmap, operations, selectedId, proposals, activeProposalId, gesture]);

  return (
    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas handles its own arrow keys, which is what the application role announces
    <canvas
      ref={canvas}
      className="preview"
      tabIndex={0}
      role="application"
      aria-describedby={hintId}
      aria-label={t("operations.canvas")}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
