import { createHash } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

// Serves the OCR models, the dictionary and the onnxruntime wasm from the app's own origin.
// Build: copied into dist/assets/ocr/<content hash>/, so the URL changes with the content and
// the files can be cached as immutable. Dev: served from /ocr/.
const require = createRequire(import.meta.url);
const ort = dirname(require.resolve("onnxruntime-web/wasm"));
const paddle = dirname(require.resolve("ppu-paddle-ocr"));
const ocv = dirname(createRequire(`${paddle}/`).resolve("ppu-ocv"));
const ocr = fileURLToPath(new URL("./src/ocr/", import.meta.url));
const models = join(ocr, "models");

// What the worker downloads. The sizes go to the page, so the download shows real progress.
const loaded: Record<string, string> = {
  "PP-OCRv6_small_det.ort": join(models, "PP-OCRv6_small_det.ort"),
  "PP-OCRv6_small_rec.ort": join(models, "PP-OCRv6_small_rec.ort"),
  "ppocrv6_dict.txt": join(models, "ppocrv6_dict.txt"),
  "ort-wasm-simd-threaded.wasm": join(ort, "ort-wasm-simd-threaded.wasm"),
};

// Licences and notices of everything above and of the code bundled into the worker.
const notices: Record<string, string> = {
  "LICENSE-APACHE-2.0.txt": join(models, "LICENSE-APACHE-2.0.txt"),
  "NOTICE.models.txt": join(models, "NOTICE.txt"),
  "NOTICE.runtime.txt": join(ocr, "NOTICE.runtime.txt"),
  "LICENSE.ppu-paddle-ocr.txt": join(paddle, "LICENSE"),
  "LICENSE.ppu-ocv.txt": join(ocv, "LICENSE"),
};

const files = { ...loaded, ...notices };

const MODULE_ID = "virtual:ocr-assets";
const RESOLVED_ID = `\0${MODULE_ID}`;
const DEV_BASE = "/ocr";

function contentHash(): string {
  const hash = createHash("sha256");
  for (const [name, path] of Object.entries(files)) {
    hash.update(name).update(readFileSync(path));
  }
  return hash.digest("hex").slice(0, 10);
}

interface OcrAssetsOptions {
  // False: the build does not carry the files and the page looks for them in /ocr/, where the
  // host serves them.
  copy?: boolean;
}

export function ocrAssets({ copy = true }: OcrAssetsOptions = {}): Plugin {
  let base = DEV_BASE;
  let hash = "";
  return {
    name: "shotmask-ocr-assets",
    configResolved(config) {
      if (config.command !== "build" || !copy) return;
      hash = contentHash();
      base = `${config.base.replace(/\/$/, "")}/assets/ocr/${hash}`;
    },
    resolveId(id) {
      return id === MODULE_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      const sizes = Object.fromEntries(
        Object.entries(loaded).map(([name, path]) => [
          name,
          statSync(path).size,
        ]),
      );
      return [
        `export const ocrBase = ${JSON.stringify(base)};`,
        `export const ocrFiles = ${JSON.stringify(sizes)};`,
      ].join("\n");
    },
    generateBundle() {
      if (!copy) return;
      for (const [name, path] of Object.entries(files)) {
        this.emitFile({
          type: "asset",
          fileName: `assets/ocr/${hash}/${name}`,
          source: readFileSync(path),
        });
      }
    },
    configureServer(server) {
      server.middlewares.use(DEV_BASE, (request, response, next) => {
        // Names are plain ASCII, so the path is matched as is, without decoding.
        const name =
          (request.url ?? "").split("?")[0]?.replace(/^\//, "") ?? "";
        const path = Object.hasOwn(files, name) ? files[name] : undefined;
        if (!path) return next();
        response.setHeader("Content-Type", "application/octet-stream");
        createReadStream(path).pipe(response);
      });
    },
  };
}

// The onnxruntime bundle names its wasm file with `new URL(..., import.meta.url)`, which makes
// the build emit a second copy of the 15 MB file. The worker always hands the runtime the bytes
// it downloaded from ocr-assets, so that fallback is never used.
export function ortWasmFromBytes(): Plugin {
  const fallback =
    'new URL("ort-wasm-simd-threaded.wasm",import.meta.url).href';
  return {
    name: "shotmask-ort-wasm-from-bytes",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/onnxruntime-web/dist/ort.wasm.bundle.min.mjs")) {
        return undefined;
      }
      if (!code.includes(fallback)) {
        throw new Error("onnxruntime-web changed: update ortWasmFromBytes");
      }
      return code.replaceAll(fallback, '""');
    },
  };
}
