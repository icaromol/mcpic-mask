import { normalizeResult, type RawResult } from "./normalize";
import type { OcrProgress, OcrResult } from "./types";

// What the recognizer asks of a PaddleOCR service. Each platform builds its own, with its own
// models and runtime.
export interface OcrService {
  recognize(image: ArrayBuffer, options: { noCache: true }): Promise<RawResult>;
  destroy(): Promise<void>;
}

// Creates an initialized service. It reports loading progress from 0 to 1.
export type LoadService = (
  report: (progress: number) => void,
) => Promise<OcrService>;

export interface Recognizer {
  recognizeImage(
    image: Uint8Array,
    signal?: AbortSignal,
    onProgress?: (progress: OcrProgress) => void,
  ): Promise<OcrResult>;
  close(): Promise<void>;
}

// The service holds the models in memory, so an idle one is let go. A later call loads it again.
export const IDLE_MS = 60_000;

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

export function createRecognizer(load: LoadService): Recognizer {
  let loaded: Promise<OcrService> | null = null;
  let report: ((progress: OcrProgress) => void) | undefined;
  let queue: Promise<void> = Promise.resolve();
  let calls = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;

  // Frees the service now instead of after IDLE_MS; a Node script needs this to exit.
  async function close(): Promise<void> {
    clearTimeout(idle);
    const current = loaded;
    loaded = null;
    await (await current?.catch(() => null))?.destroy();
  }

  async function work(
    image: Uint8Array,
    signal: AbortSignal | undefined,
  ): Promise<OcrResult> {
    const attempt =
      loaded ?? load((progress) => report?.({ phase: "loading", progress }));
    loaded = attempt;
    const service = await attempt.catch((error) => {
      if (loaded === attempt) loaded = null;
      throw error;
    });
    // An abort while loading lets the load finish, keeping the service for the next call.
    signal?.throwIfAborted();
    report?.({ phase: "recognizing", progress: 0 });
    // The service takes the file bytes on their own, not a view into a larger buffer.
    const bytes = image.buffer.slice(
      image.byteOffset,
      image.byteOffset + image.byteLength,
    ) as ArrayBuffer;
    const result = await service.recognize(bytes, { noCache: true });
    report?.({ phase: "recognizing", progress: 1 });
    return normalizeResult(result);
  }

  // One image at a time: the service is shared and so is the progress callback. A call takes the
  // next turn only after the previous one has fully unwound, so an aborted call can never touch
  // a service that a later call started.
  async function recognizeImage(
    image: Uint8Array,
    signal?: AbortSignal,
    onProgress?: (progress: OcrProgress) => void,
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
      if (calls === 0) idle = setTimeout(() => void close(), IDLE_MS);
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
    // Recognition cannot be cancelled, so an abort settles the call at once while the turn is
    // handed on only when the service is free.
    const running = work(image, signal).finally(() => {
      release();
      finish();
    });
    try {
      return await abortable(running, signal);
    } finally {
      // A call queued behind this one may already have installed its own callback.
      if (report === onProgress) report = undefined;
    }
  }

  return { recognizeImage, close };
}
