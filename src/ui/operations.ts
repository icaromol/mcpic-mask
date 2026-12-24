import type {
  BlurCover,
  Cover,
  HatchCover,
  LabelCover,
  Operation,
  PixelateCover,
  Region,
  ReplaceCover,
  SolidCover,
} from "../core/cover/types";

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  width: number;
  height: number;
}

export interface OperationsState {
  operations: Operation[];
  past: Operation[][];
  future: Operation[][];
  nextId: number;
}

export type Handle = "nw" | "ne" | "sw" | "se";

export const MIN_REGION_SIZE = 2;

export const BLACK = "#000000";
export const WHITE = "#ffffff";

export const BULLETS = "••••••••";
export const FAKE_PASSWORD = "hunter2";

export const DEFAULT_COVER: SolidCover = { type: "solid", color: BLACK };

export function solidCover(color: string): SolidCover {
  return { type: "solid", color };
}

export function labelCover(color: string, text: string): LabelCover {
  return { type: "label", color, text };
}

export function hatchCover(color: string): HatchCover {
  return { type: "hatch", color };
}

export function replaceCover(color: string, text: string): ReplaceCover {
  return { type: "replace", color, text };
}

export function pixelateCover(strength: number): PixelateCover {
  return { type: "pixelate", strength };
}

export function blurCover(strength: number): BlurCover {
  return { type: "blur", strength };
}

// Pixelate and blur keep information that can often be partly recovered, so the UI warns about them.
export function isEffect(cover: Cover): cover is PixelateCover | BlurCover {
  return cover.type === "pixelate" || cover.type === "blur";
}

export function createOperationsState(): OperationsState {
  return { operations: [], past: [], future: [], nextId: 1 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function round(value: number): number {
  return Math.round(value);
}

function sameRegion(a: Region, b: Region): boolean {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

function sameCover(a: Cover, b: Cover): boolean {
  if (a.type !== b.type) return false;
  if ("color" in a && "color" in b && a.color !== b.color) return false;
  if ("text" in a && "text" in b && a.text !== b.text) return false;
  if ("strength" in a && "strength" in b && a.strength !== b.strength) {
    return false;
  }
  return true;
}

export function regionFromPoints(
  start: Point,
  end: Point,
  bounds: Bounds,
): Region {
  const x1 = clamp(round(start.x), 0, bounds.width);
  const y1 = clamp(round(start.y), 0, bounds.height);
  const x2 = clamp(round(end.x), 0, bounds.width);
  const y2 = clamp(round(end.y), 0, bounds.height);
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export function clampRegion(region: Region, bounds: Bounds): Region {
  const width = clamp(round(region.width), 0, bounds.width);
  const height = clamp(round(region.height), 0, bounds.height);
  return {
    x: clamp(round(region.x), 0, bounds.width - width),
    y: clamp(round(region.y), 0, bounds.height - height),
    width,
    height,
  };
}

export function moveRegionBy(
  region: Region,
  dx: number,
  dy: number,
  bounds: Bounds,
): Region {
  const width = clamp(round(region.width), 0, bounds.width);
  const height = clamp(round(region.height), 0, bounds.height);
  return {
    x: clamp(round(region.x) + round(dx), 0, bounds.width - width),
    y: clamp(round(region.y) + round(dy), 0, bounds.height - height),
    width,
    height,
  };
}

export function resizeRegionFromHandle(
  region: Region,
  handle: Handle,
  point: Point,
  bounds: Bounds,
): Region {
  const anchors: Record<Handle, Point> = {
    nw: { x: region.x + region.width, y: region.y + region.height },
    ne: { x: region.x, y: region.y + region.height },
    sw: { x: region.x + region.width, y: region.y },
    se: { x: region.x, y: region.y },
  };
  return regionFromPoints(anchors[handle], point, bounds);
}

export function hitTestHandle(
  region: Region,
  point: Point,
  tolerance: number,
): Handle | null {
  const handles: Array<[Handle, Point]> = [
    ["nw", { x: region.x, y: region.y }],
    ["ne", { x: region.x + region.width, y: region.y }],
    ["sw", { x: region.x, y: region.y + region.height }],
    ["se", { x: region.x + region.width, y: region.y + region.height }],
  ];
  for (const [handle, corner] of handles) {
    if (
      Math.abs(point.x - corner.x) <= tolerance &&
      Math.abs(point.y - corner.y) <= tolerance
    ) {
      return handle;
    }
  }
  return null;
}

export function containsPoint(region: Region, point: Point): boolean {
  return (
    point.x >= region.x &&
    point.x <= region.x + region.width &&
    point.y >= region.y &&
    point.y <= region.y + region.height
  );
}

function commit(
  state: OperationsState,
  operations: Operation[],
): OperationsState {
  return {
    operations,
    past: [...state.past, state.operations],
    future: [],
    nextId: state.nextId,
  };
}

export function addOperation(
  state: OperationsState,
  region: Region,
  cover: Cover = DEFAULT_COVER,
): OperationsState {
  if (region.width <= 0 || region.height <= 0) return state;
  return {
    ...commit(state, [
      ...state.operations,
      { id: state.nextId, region, cover },
    ]),
    nextId: state.nextId + 1,
  };
}

export function replaceRegion(
  state: OperationsState,
  id: number,
  region: Region,
): OperationsState {
  const current = state.operations.find((operation) => operation.id === id);
  if (!current || sameRegion(current.region, region)) return state;
  return commit(
    state,
    state.operations.map((operation) =>
      operation.id === id ? { ...operation, region } : operation,
    ),
  );
}

export function setCover(
  state: OperationsState,
  id: number,
  cover: Cover,
): OperationsState {
  const current = state.operations.find((operation) => operation.id === id);
  if (!current || sameCover(current.cover, cover)) return state;
  return commit(
    state,
    state.operations.map((operation) =>
      operation.id === id ? { ...operation, cover } : operation,
    ),
  );
}

// One undo entry for every region, whatever its previous cover.
export function setAllCovers(
  state: OperationsState,
  cover: Cover,
): OperationsState {
  if (
    state.operations.every((operation) => sameCover(operation.cover, cover))
  ) {
    return state;
  }
  return commit(
    state,
    state.operations.map((operation) => ({ ...operation, cover })),
  );
}

export function moveOperation(
  state: OperationsState,
  id: number,
  dx: number,
  dy: number,
  bounds: Bounds,
): OperationsState {
  const operation = state.operations.find((item) => item.id === id);
  if (!operation) return state;
  return replaceRegion(
    state,
    id,
    moveRegionBy(operation.region, dx, dy, bounds),
  );
}

export function resizeOperation(
  state: OperationsState,
  id: number,
  handle: Handle,
  point: Point,
  bounds: Bounds,
): OperationsState {
  const operation = state.operations.find((item) => item.id === id);
  if (!operation) return state;
  return replaceRegion(
    state,
    id,
    resizeRegionFromHandle(operation.region, handle, point, bounds),
  );
}

export function deleteOperation(
  state: OperationsState,
  id: number,
): OperationsState {
  if (!state.operations.some((operation) => operation.id === id)) return state;
  return commit(
    state,
    state.operations.filter((operation) => operation.id !== id),
  );
}

export type NudgeKind = "move" | "resize" | "label" | "replace" | "strength";

export interface Nudge {
  id: number;
  kind: NudgeKind;
  at: number;
}

export const NUDGE_WINDOW_MS = 500;

// Edits of one kind on one region inside the window share a single undo entry. Only an edit
// that changed something arms the window; a no-op leaves it as it was.
export function applyNudge(
  before: OperationsState,
  after: OperationsState,
  id: number,
  kind: NudgeKind,
  previous: Nudge | null,
  now: number,
): { state: OperationsState; nudge: Nudge | null } {
  if (after === before) return { state: before, nudge: previous };
  const merge =
    previous !== null &&
    previous.id === id &&
    previous.kind === kind &&
    now - previous.at < NUDGE_WINDOW_MS;
  return {
    state: merge ? { ...after, past: before.past } : after,
    nudge: { id, kind, at: now },
  };
}

export function undo(state: OperationsState): OperationsState {
  const previous = state.past.at(-1);
  if (!previous) return state;
  return {
    operations: previous,
    past: state.past.slice(0, -1),
    future: [state.operations, ...state.future],
    nextId: state.nextId,
  };
}

export function redo(state: OperationsState): OperationsState {
  const next = state.future[0];
  if (!next) return state;
  return {
    operations: next,
    past: [...state.past, state.operations],
    future: state.future.slice(1),
    nextId: state.nextId,
  };
}

export function canUndo(state: OperationsState): boolean {
  return state.past.length > 0;
}

export function canRedo(state: OperationsState): boolean {
  return state.future.length > 0;
}
