import { describe, expect, it } from "vitest";
import {
  addOperation,
  blurCover,
  createOperationsState,
  deleteOperation,
  hatchCover,
  labelCover,
  pixelateCover,
  redo,
  replaceCover,
  solidCover,
  undo,
} from "../ui/operations";
import {
  type CoverSettings,
  coverOf,
  restoredSelection,
} from "./cover-settings";

const settings: CoverSettings = {
  type: "solid",
  color: "#112233",
  label: "REDACTED",
  replacement: "••••",
  strength: 7,
};

const region = { x: 10, y: 10, width: 20, height: 10 };

describe("coverOf", () => {
  it("builds each cover type from the panel settings", () => {
    expect(coverOf(settings)).toEqual(solidCover("#112233"));
    expect(coverOf({ ...settings, type: "label" })).toEqual(
      labelCover("#112233", "REDACTED"),
    );
    expect(coverOf({ ...settings, type: "hatch" })).toEqual(
      hatchCover("#112233"),
    );
    expect(coverOf({ ...settings, type: "replace" })).toEqual(
      replaceCover("#112233", "••••"),
    );
    expect(coverOf({ ...settings, type: "pixelate" })).toEqual(
      pixelateCover(7),
    );
    expect(coverOf({ ...settings, type: "blur" })).toEqual(blurCover(7));
  });
});

describe("restoredSelection", () => {
  const first = addOperation(
    createOperationsState(),
    region,
    solidCover("#000000"),
  );
  const firstId = first.operations[0]?.id ?? -1;
  const second = addOperation(first, region, solidCover("#000000"));
  const secondId = second.operations[1]?.id ?? -1;

  it("selects the region an undo of a delete brings back", () => {
    const deleted = deleteOperation(second, secondId);
    expect(restoredSelection(deleted, undo(deleted), null)).toBe(secondId);
  });

  it("selects the region a redo of an add brings back", () => {
    const undone = undo(second);
    expect(restoredSelection(undone, redo(undone), null)).toBe(secondId);
  });

  it("keeps the selection while its region is still there", () => {
    const undone = undo(second);
    expect(restoredSelection(second, undone, firstId)).toBe(firstId);
  });

  it("drops the selection when its region is gone", () => {
    expect(restoredSelection(second, undo(second), secondId)).toBeNull();
  });

  it("leaves no selection when none was set and nothing came back", () => {
    expect(restoredSelection(second, undo(second), null)).toBeNull();
  });
});
