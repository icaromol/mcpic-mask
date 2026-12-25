import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PaddleOcrService } from "ppu-paddle-ocr";
import { createRecognizer, type Recognizer } from "./recognizer";

// The models ship in the package and are always handed over as bytes: given a path or nothing,
// the service downloads them from a third party.
const MODELS = fileURLToPath(new URL("../../ocr/models/", import.meta.url));

async function model(name: string): Promise<ArrayBuffer> {
  const file = await readFile(MODELS + name);
  return file.buffer.slice(
    file.byteOffset,
    file.byteOffset + file.byteLength,
  ) as ArrayBuffer;
}

const recognizer = createRecognizer(async (report) => {
  report(0);
  const [detection, recognition, charactersDictionary] = await Promise.all([
    model("PP-OCRv6_small_det.ort"),
    model("PP-OCRv6_small_rec.ort"),
    model("ppocrv6_dict.txt"),
  ]);
  report(0.5);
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

export const recognizeImage: Recognizer["recognizeImage"] =
  recognizer.recognizeImage;
export const closeOcr: Recognizer["close"] = recognizer.close;
