export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SolidCover {
  type: "solid";
  color: string;
}

export interface LabelCover {
  type: "label";
  color: string;
  text: string;
}

export interface HatchCover {
  type: "hatch";
  color: string;
}

export interface ReplaceCover {
  type: "replace";
  color: string;
  text: string;
}

// Strength is a percentage of the region's shorter side; see effects.ts.
export interface PixelateCover {
  type: "pixelate";
  strength: number;
}

export interface BlurCover {
  type: "blur";
  strength: number;
}

export type Cover =
  | SolidCover
  | LabelCover
  | HatchCover
  | ReplaceCover
  | PixelateCover
  | BlurCover;
export type CoverType = Cover["type"];

export interface Operation {
  id: number;
  region: Region;
  cover: Cover;
}
