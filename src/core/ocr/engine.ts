import { createWorker, type ImageLike, OEM, type Worker } from "tesseract.js";
import { normalizeBlocks } from "./normalize";
import type { OcrLanguage, OcrProgress, OcrResult } from "./types";

// Loaded on demand: this chunk holds the Tesseract.js client, and the worker,
// wasm core and language data are fetched only when a worker is first created.

// Where Tesseract.js finds its files. The language data is required, so it is never fetched
// from the default CDN. A browser also needs its own worker and wasm core.
export interface OcrAssets {
  langPath: string;
  workerPath?: string;
  corePath?: string;
}

interface Loaded {
  worker: Worker;
  languages: string;
}

const LOADING_STAGES = [
  "loading tesseract core",
  "initializing tesseract",
  "loading language traineddata",
  "initializing api",
];

let loaded: Promise<Loaded> | null = null;
let report: ((progress: OcrProgress) => void) | undefined;
let queue: Promise<void> = Promise.resolve();
// The worker holds the wasm core and the language data in memory, so an idle one is let go.
// A later call starts a fresh one.
export const IDLE_MS = 60_000;
let calls = 0;
let idle: ReturnType<typeof setTimeout> | undefined;

function onLog({ status, progress }: { status: string; progress: number }) {
  const stage = LOADING_STAGES.indexOf(status);
  if (stage >= 0) {
    report?.({
      phase: "loading",
      progress: (stage + progress) / LOADING_STAGES.length,
    });
  } else if (status === "recognizing text") {
    report?.({ phase: "recognizing", progress });
  }
}

async function start(languages: string, assets: OcrAssets): Promise<Loaded> {
  // Tesseract.js never settles when the language data fails to load, but reports it here.
  let fail: (error: Error) => void = () => {};
  const failed = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const options = {
    ...assets,
    // A blob: worker would need blob: in worker-src, and its imports would not be same-origin.
    workerBlobURL: false,
    cacheMethod: "none",
    logger: onLog,
    errorHandler: (error: unknown) => fail(new Error(String(error))),
  };
  // Tesseract.js only returns a worker's handle on success, and a worker nobody holds keeps a
  // Node process alive. So it starts with no language, and the data loads once we hold it.
  const worker = await Promise.race([
    createWorker([], OEM.LSTM_ONLY, options),
    failed,
  ]);
  try {
    await Promise.race([worker.reinitialize(languages), failed]);
  } catch (error) {
    await worker.terminate();
    throw error;
  }
  return { worker, languages };
}

// Frees the worker now instead of after IDLE_MS; a Node script needs this to exit.
export async function closeOcr(): Promise<void> {
  clearTimeout(idle);
  const current = loaded;
  loaded = null;
  await (await current?.catch(() => null))?.worker.terminate();
}

interface Job {
  // Set once the worker is recognizing: it cannot be cancelled, only terminated.
  recognizing: boolean;
}

async function work(
  image: Uint8Array,
  languages: string,
  assets: OcrAssets,
  signal: AbortSignal | undefined,
  job: Job,
): Promise<OcrResult> {
  const attempt = loaded ?? start(languages, assets);
  loaded = attempt;
  const entry = await attempt.catch((error) => {
    if (loaded === attempt) loaded = null;
    throw error;
  });
  signal?.throwIfAborted();
  if (entry.languages !== languages) {
    await entry.worker.reinitialize(languages);
    entry.languages = languages;
    signal?.throwIfAborted();
  }
  job.recognizing = true;
  const { data } = await entry.worker.recognize(
    // Typed for Node's Buffer, but both builds read any Uint8Array.
    image as ImageLike,
    {},
    { blocks: true },
  );
  return normalizeBlocks(data.blocks ?? []);
}

function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", onAbort);
    });
  });
}

// One image at a time: the worker is shared and so is the progress callback. A call takes the
// next turn only after the previous one has fully unwound, so an aborted call can never touch
// a worker that a later call started.
export async function recognizeImage(
  image: Uint8Array,
  languages: OcrLanguage[],
  assets: OcrAssets,
  signal: AbortSignal | undefined,
  onProgress: ((progress: OcrProgress) => void) | undefined,
): Promise<OcrResult> {
  signal?.throwIfAborted();
  calls += 1;
  clearTimeout(idle);
  let finished = false;
  // Every path out of this call ends up here once, and the last one arms the idle timer.
  const finish = () => {
    if (finished) return;
    finished = true;
    calls -= 1;
    if (calls === 0) idle = setTimeout(() => void closeOcr(), IDLE_MS);
  };
  const previous = queue;
  let release = () => {};
  queue = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await abortable(previous, signal);
    signal?.throwIfAborted();
  } catch (error) {
    // Give up our turn only once the one ahead of us is done.
    void previous.then(release);
    finish();
    throw error;
  }

  report = onProgress;
  const job: Job = { recognizing: false };
  let onAbort = () => {};
  // Terminating a Tesseract.js worker leaves its pending jobs unsettled, so an abort during
  // recognition settles the call itself and hands the turn on. An abort while loading just
  // lets the load finish (keeping the worker for the next call) and work() bails out after it.
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => {
      if (job.recognizing) {
        void closeOcr();
        release();
        finish();
      }
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  const running = work(image, languages.join("+"), assets, signal, job).finally(
    () => {
      release();
      finish();
    },
  );
  try {
    return await Promise.race([running, aborted]);
  } finally {
    signal?.removeEventListener("abort", onAbort);
    // A call queued behind this one may already have installed its own callback.
    if (report === onProgress) report = undefined;
  }
}
