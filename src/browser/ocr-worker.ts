import { env } from "onnxruntime-web";
import { PaddleOcrService } from "ppu-paddle-ocr/web";
import { createRecognizer } from "../core/ocr/recognizer";
import type { FromWorker, OcrAssets, ToWorker } from "./ocr-protocol";

// Reads a same-origin file and reports each chunk as it arrives. The size is the one the build
// recorded: it also catches a truncated file and an error page served in place of the file.
async function download(
  url: string,
  size: number,
  onBytes: (bytes: number) => void,
): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`Could not download ${url} (${response.status})`);
  }
  const bytes = new Uint8Array(size);
  let received = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > size) throw new Error(`${url} is too large`);
    bytes.set(value, received);
    received += value.length;
    onBytes(value.length);
  }
  if (received !== size) throw new Error(`${url} is incomplete`);
  return bytes.buffer;
}

let assets: OcrAssets | undefined;

// Always from the app's own files: the service downloads from a third party any model it is
// not handed as bytes, and the runtime looks for its wasm on a CDN unless told otherwise.
const recognizer = createRecognizer(async (report) => {
  if (!assets) throw new Error("The OCR worker was not initialized");
  const { base, files } = assets;
  const total = Object.values(files).reduce((sum, size) => sum + size, 0);
  let done = 0;
  report(0);
  const fetched = await Promise.all(
    Object.entries(files).map(
      async ([name, size]) =>
        [
          name,
          await download(`${base}/${name}`, size, (bytes) => {
            done += bytes;
            report(done / total);
          }),
        ] as const,
    ),
  );
  const file = Object.fromEntries(fetched);
  const [detection, recognition, charactersDictionary, wasm] = [
    file["PP-OCRv6_small_det.ort"],
    file["PP-OCRv6_small_rec.ort"],
    file["ppocrv6_dict.txt"],
    file["ort-wasm-simd-threaded.wasm"],
  ];
  if (!detection || !recognition || !charactersDictionary || !wasm) {
    throw new Error("An OCR file is missing");
  }
  env.wasm.wasmPaths = { wasm: `${base}/ort-wasm-simd-threaded.wasm` };
  env.wasm.wasmBinary = wasm;
  env.wasm.numThreads = 1;
  const service = new PaddleOcrService({
    model: { detection, recognition, charactersDictionary },
    session: { executionProviders: ["wasm"], logSeverityLevel: 4 },
  });
  try {
    await service.initialize();
  } catch (error) {
    await service.destroy();
    throw error;
  }
  report(1);
  return service;
});

const running = new Map<number, AbortController>();

function send(message: FromWorker) {
  self.postMessage(message);
}

async function recognize(id: number, image: Uint8Array) {
  const controller = new AbortController();
  running.set(id, controller);
  try {
    const result = await recognizer.recognizeImage(
      image,
      controller.signal,
      (progress) => send({ type: "progress", id, progress }),
    );
    send({ type: "result", id, result });
  } catch (error) {
    send({
      type: "error",
      id,
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    running.delete(id);
  }
}

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  if (message.type === "init") {
    assets = message.assets;
  } else if (message.type === "recognize") {
    void recognize(message.id, message.image);
  } else {
    running.get(message.id)?.abort();
  }
};
