import { ocrBase, ocrFiles } from "virtual:ocr-assets";
import type { OcrProgress, OcrResult } from "../core/ocr/types";
import { getOcrBase } from "./ocr-base";
import type { FromWorker, ToWorker } from "./ocr-protocol";

export interface OcrOptions {
  signal?: AbortSignal;
  onProgress?: (progress: OcrProgress) => void;
}

export type OcrSource =
  ImageBitmap | ImageData | HTMLCanvasElement | OffscreenCanvas;

interface Pending {
  resolve: (result: OcrResult) => void;
  reject: (error: Error) => void;
  onProgress?: (progress: OcrProgress) => void;
}

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, Pending>();

async function toPng(source: OcrSource): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(source.width, source.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  if (source instanceof ImageData) {
    context.putImageData(source, 0, 0);
  } else {
    context.drawImage(source, 0, 0);
  }
  const png = await canvas.convertToBlob({ type: "image/png" });
  return new Uint8Array(await png.arrayBuffer());
}

function post(
  target: Worker,
  message: ToWorker,
  transfer: Transferable[] = [],
) {
  target.postMessage(message, transfer);
}

function fail(error: Error) {
  worker?.terminate();
  worker = undefined;
  for (const call of pending.values()) call.reject(error);
  pending.clear();
}

// The worker is made on the first call, so nothing of the OCR is requested before then. It stays
// for the next call and holds the models, which it lets go of when idle.
function ensureWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL("./ocr-worker.ts", import.meta.url), {
    type: "module",
  });
  created.onmessage = (event: MessageEvent<FromWorker>) => {
    const message = event.data;
    const call = pending.get(message.id);
    if (!call) return;
    if (message.type === "progress") {
      call.onProgress?.(message.progress);
      return;
    }
    pending.delete(message.id);
    if (message.type === "result") call.resolve(message.result);
    else call.reject(new Error(message.message));
  };
  created.onerror = (event) => {
    event.preventDefault();
    fail(new Error(event.message || "The OCR worker failed"));
  };
  created.onmessageerror = () => fail(new Error("The OCR worker failed"));
  post(created, {
    type: "init",
    assets: { base: getOcrBase() ?? ocrBase, files: ocrFiles },
  });
  worker = created;
  return created;
}

// Runs OCR in a Web Worker. The runtime, the models and the dictionary load on the first call,
// from the app's own origin. Word and line boxes are in image pixel coordinates.
export async function recognize(
  source: OcrSource,
  options: OcrOptions = {},
): Promise<OcrResult> {
  const { signal, onProgress } = options;
  signal?.throwIfAborted();
  const image = await toPng(source);
  signal?.throwIfAborted();
  const target = ensureWorker();
  const id = nextId++;
  return new Promise<OcrResult>((resolve, reject) => {
    const onAbort = () => {
      pending.delete(id);
      post(target, { type: "cancel", id });
      reject(signal?.reason);
    };
    const settle = <T>(finish: (value: T) => void) => {
      return (value: T) => {
        signal?.removeEventListener("abort", onAbort);
        finish(value);
      };
    };
    pending.set(id, {
      resolve: settle(resolve),
      reject: settle(reject),
      onProgress,
    });
    signal?.addEventListener("abort", onAbort, { once: true });
    post(target, { type: "recognize", id, image }, [image.buffer]);
  });
}
