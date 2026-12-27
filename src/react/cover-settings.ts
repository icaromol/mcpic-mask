import type { Cover, CoverType } from "../core/cover/types";
import {
  blurCover,
  hatchCover,
  labelCover,
  type OperationsState,
  pixelateCover,
  replaceCover,
  solidCover,
} from "../ui/operations";

export interface CoverSettings {
  type: CoverType;
  color: string;
  label: string;
  replacement: string;
  strength: number;
}

export function coverOf({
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

// An undo or redo selects the region it brought back; the selection is dropped when its region is gone.
export function restoredSelection(
  before: OperationsState,
  after: OperationsState,
  selectedId: number | null,
): number | null {
  const known = new Set(before.operations.map((item) => item.id));
  const restored = after.operations.find((item) => !known.has(item.id));
  if (restored) return restored.id;
  return after.operations.some((item) => item.id === selectedId)
    ? selectedId
    : null;
}
