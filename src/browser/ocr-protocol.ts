import type { OcrProgress, OcrResult } from "../core/ocr/types";

export interface OcrAssets {
  // Same-origin directory with the files below.
  base: string;
  // The files to download and their size in bytes.
  files: Record<string, number>;
}

export type ToWorker =
  | { type: "init"; assets: OcrAssets }
  | { type: "recognize"; id: number; image: Uint8Array }
  | { type: "cancel"; id: number };

export type FromWorker =
  | { type: "progress"; id: number; progress: OcrProgress }
  | { type: "result"; id: number; result: OcrResult }
  | { type: "error"; id: number; message: string };
