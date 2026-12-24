import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OcrProgress } from "./types";

interface Job {
  resolve: (value: unknown) => void;
}

const jobs: Job[] = [];
let logger: (message: { status: string; progress: number }) => void;
const terminate = vi.fn(async () => {});
const reinitialize = vi.fn(async (_langs: string) => {});
const createWorker = vi.fn(async (_langs: string[], _oem: number, options) => {
  logger = options.logger;
  return {
    reinitialize,
    terminate,
    // Like Tesseract.js, a recognize that never gets an answer just stays pending.
    recognize: () =>
      new Promise((resolve) => {
        jobs.push({ resolve });
      }),
  };
});

vi.mock("tesseract.js", () => ({ createWorker, OEM: { LSTM_ONLY: 1 } }));

const image = new Uint8Array([1]);
const assets = { langPath: "/ocr" };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  jobs.length = 0;
  createWorker.mockClear();
  terminate.mockClear();
  vi.resetModules();
});

describe("recognizeImage", () => {
  it("keeps progress flowing to a queued call when the call ahead is aborted", async () => {
    const { recognizeImage } = await import("./engine");
    const controller = new AbortController();
    const a = recognizeImage(
      image,
      ["eng"],
      assets,
      controller.signal,
      undefined,
    );
    const aSettled = a.catch(() => {});
    await flush();
    expect(jobs).toHaveLength(1);

    const events: OcrProgress[] = [];
    const b = recognizeImage(image, ["eng"], assets, undefined, (p) =>
      events.push(p),
    );
    void b.catch(() => {});

    controller.abort();
    await aSettled;
    await flush();
    logger({ status: "recognizing text", progress: 0.5 });

    expect(events).toEqual([{ phase: "recognizing", progress: 0.5 }]);
    expect(terminate).toHaveBeenCalledOnce();
  });

  it("does not start a load for a call aborted while it waited", async () => {
    const { recognizeImage } = await import("./engine");
    const first = new AbortController();
    const a = recognizeImage(image, ["eng"], assets, first.signal, undefined);
    void a.catch(() => {});
    await flush();

    const second = new AbortController();
    const b = recognizeImage(image, ["eng"], assets, second.signal, undefined);
    second.abort();
    await expect(b).rejects.toMatchObject({ name: "AbortError" });
    first.abort();
    await flush();
    expect(createWorker).toHaveBeenCalledTimes(1);
  });

  it("terminates a worker whose language data does not load", async () => {
    const { recognizeImage } = await import("./engine");
    reinitialize.mockRejectedValueOnce(new Error("no such file"));

    await expect(
      recognizeImage(image, ["eng"], assets, undefined, undefined),
    ).rejects.toThrow("no such file");
    expect(terminate).toHaveBeenCalledOnce();
  });

  describe("idle worker", () => {
    const answer = { data: { blocks: [] } };

    async function runOnce(
      recognizeImage: typeof import("./engine").recognizeImage,
      job: number,
    ) {
      const call = recognizeImage(image, ["eng"], assets, undefined, undefined);
      await vi.advanceTimersByTimeAsync(0);
      jobs[job]?.resolve(answer);
      await call;
    }

    it("terminates the worker after it has been idle, and starts a new one for the next call", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage, IDLE_MS } = await import("./engine");
        await runOnce(recognizeImage, 0);
        await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
        expect(terminate).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(terminate).toHaveBeenCalledOnce();

        await runOnce(recognizeImage, 1);
        expect(createWorker).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps the worker while calls keep coming", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage, IDLE_MS } = await import("./engine");
        await runOnce(recognizeImage, 0);
        await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
        await runOnce(recognizeImage, 1);
        await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
        expect(terminate).not.toHaveBeenCalled();
        expect(createWorker).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it("leaves no idle timer behind after closeOcr, so a script can exit", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage, closeOcr } = await import("./engine");
        await runOnce(recognizeImage, 0);
        await closeOcr();
        expect(terminate).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    });

    it("does not terminate a worker that a call is still using", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage, IDLE_MS } = await import("./engine");
        const call = recognizeImage(
          image,
          ["eng"],
          assets,
          undefined,
          undefined,
        );
        await vi.advanceTimersByTimeAsync(IDLE_MS * 2);
        expect(terminate).not.toHaveBeenCalled();
        jobs[0]?.resolve(answer);
        await call;
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
