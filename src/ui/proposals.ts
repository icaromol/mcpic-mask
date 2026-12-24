import type { Cover, Region } from "../core/cover/types";
import type { Category } from "../core/detect/categories";
import { addOperation, type OperationsState } from "./operations";

// A box the detector found. It is not part of the operations, so nothing is covered in the
// pixels or exported until the user accepts it.
export interface Proposal {
  id: number;
  category: Category;
  region: Region;
}

// Pixel rounding of a region edge must not make a covered box look uncovered.
const TOLERANCE = 1;

// Only a box that an existing region fully contains is skipped: a partly covered secret still
// shows up for review.
export function isCovered(region: Region, covers: Region[]): boolean {
  return covers.some(
    (cover) =>
      cover.x - TOLERANCE <= region.x &&
      cover.y - TOLERANCE <= region.y &&
      cover.x + cover.width + TOLERANCE >= region.x + region.width &&
      cover.y + cover.height + TOLERANCE >= region.y + region.height,
  );
}

// One undo step for the whole batch.
export function addOperations(
  state: OperationsState,
  regions: Region[],
  cover: Cover,
): OperationsState {
  const next = regions.reduce(
    (current, region) => addOperation(current, region, cover),
    state,
  );
  if (next === state) return state;
  return { ...next, past: [...state.past, state.operations] };
}
