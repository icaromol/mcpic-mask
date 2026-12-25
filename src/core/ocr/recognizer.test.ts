import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRecognizer, IDLE_MS, type OcrService } from "./recognizer";
import type { OcrProgress } from "./types";

interface Job {
  image: ArrayBuffer;
  resolve: (value: { lines: [] }) => void;
}

const jobs: Job[] = [];
const destroy = vi.fn(async () => {});
// A recognize stays pending until the test answers it.
const recognize = vi.fn(
  (image: ArrayBuffer) =>
    new Promise<{ lines: [] }>((resolve) => {
      jobs.push({ image, resolve });
    }),
);
const service: OcrService = { recognize, destroy };
const load = vi.fn(async (_report: (progress: number) => void) => service);

const image = new Uint8Array([1]);
const empty = { lines: [] as [] };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function create() {
  return createRecognizer(load);
}

beforeEach(() => {
  jobs.length = 0;
  load.mockClear();
  destroy.mockClear();
});

describe("recognizeImage", () => {
  it("passes the bytes of the view, not of its whole buffer", async () => {
    const { recognizeImage } = create();
    const whole = new Uint8Array([9, 1, 2, 3, 9]);
    const call = recognizeImage(whole.subarray(1, 4));
    await flush();

    expect([...new Uint8Array(jobs[0]?.image ?? [])]).toEqual([1, 2, 3]);
    jobs[0]?.resolve(empty);
    await call;
  });

  it("returns the normalized result", async () => {
    const { recognizeImage } = create();
    const call = recognizeImage(image);
    await flush();
    jobs[0]?.resolve(empty);

    await expect(call).resolves.toEqual({ text: "", words: [], lines: [] });
  });

  it("runs one image at a time, in order", async () => {
    const { recognizeImage } = create();
    const a = recognizeImage(image);
    const b = recognizeImage(image);
    await flush();
    expect(jobs).toHaveLength(1);

    jobs[0]?.resolve(empty);
    await a;
    await flush();
    expect(jobs).toHaveLength(2);
    jobs[1]?.resolve(empty);
    await b;
    expect(load).toHaveBeenCalledOnce();
  });

  it("reports loading and recognizing progress to the call that is running", async () => {
    const { recognizeImage } = create();
    load.mockImplementationOnce(async (report) => {
      report(0.5);
      return service;
    });
    const events: OcrProgress[] = [];
    const call = recognizeImage(image, undefined, (p) => events.push(p));
    await flush();
    jobs[0]?.resolve(empty);
    await call;

    expect(events).toEqual([
      { phase: "loading", progress: 0.5 },
      { phase: "recognizing", progress: 0 },
      { phase: "recognizing", progress: 1 },
    ]);
  });

  it("keeps progress flowing to a queued call when the call ahead is aborted", async () => {
    const { recognizeImage } = create();
    const controller = new AbortController();
    const a = recognizeImage(image, controller.signal);
    const aSettled = a.catch(() => {});
    await flush();
    expect(jobs).toHaveLength(1);

    const events: OcrProgress[] = [];
    const b = recognizeImage(image, undefined, (p) => events.push(p));

    controller.abort();
    await aSettled;
    await expect(a).rejects.toMatchObject({ name: "AbortError" });
    // The service is still reading the first image, so the second waits for it.
    await flush();
    expect(jobs).toHaveLength(1);
    expect(events).toEqual([]);

    jobs[0]?.resolve(empty);
    await flush();
    expect(jobs).toHaveLength(2);
    jobs[1]?.resolve(empty);
    await b;
    expect(events).toEqual([
      { phase: "recognizing", progress: 0 },
      { phase: "recognizing", progress: 1 },
    ]);
    expect(load).toHaveBeenCalledOnce();
  });

  it("rejects at once when aborted while recognizing", async () => {
    const { recognizeImage } = create();
    const controller = new AbortController();
    const call = recognizeImage(image, controller.signal);
    await flush();

    controller.abort(new Error("stop"));

    await expect(call).rejects.toThrow("stop");
  });

  it("rejects a call that is already aborted without loading", async () => {
    const { recognizeImage } = create();
    const controller = new AbortController();
    controller.abort();

    await expect(
      recognizeImage(image, controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(load).not.toHaveBeenCalled();
  });

  it("does not start a load for a call aborted while it waited", async () => {
    const { recognizeImage } = create();
    const first = new AbortController();
    const a = recognizeImage(image, first.signal);
    void a.catch(() => {});
    await flush();

    const second = new AbortController();
    const b = recognizeImage(image, second.signal);
    second.abort();
    await expect(b).rejects.toMatchObject({ name: "AbortError" });
    first.abort();
    await flush();
    jobs[0]?.resolve(empty);
    await flush();
    expect(load).toHaveBeenCalledTimes(1);
    expect(jobs).toHaveLength(1);
  });

  it("keeps the loaded service when a call is aborted while loading", async () => {
    const { recognizeImage } = create();
    let finish: () => void = () => {};
    load.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return service;
    });
    const controller = new AbortController();
    const a = recognizeImage(image, controller.signal);
    await flush();
    controller.abort();
    await expect(a).rejects.toMatchObject({ name: "AbortError" });
    finish();
    await flush();
    expect(jobs).toHaveLength(0);

    const b = recognizeImage(image);
    await flush();
    jobs[0]?.resolve(empty);
    await b;
    expect(load).toHaveBeenCalledOnce();
  });

  it("tries to load again after a load fails", async () => {
    const { recognizeImage } = create();
    load.mockRejectedValueOnce(new Error("no such file"));

    await expect(recognizeImage(image)).rejects.toThrow("no such file");

    const call = recognizeImage(image);
    await flush();
    jobs[0]?.resolve(empty);
    await call;
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("passes on the error of a read, and the next call still works", async () => {
    recognize.mockRejectedValueOnce(new Error("bad image"));
    const { recognizeImage } = create();

    await expect(recognizeImage(image)).rejects.toThrow("bad image");

    const call = recognizeImage(image);
    await flush();
    jobs[0]?.resolve(empty);
    await call;
    expect(load).toHaveBeenCalledOnce();
  });

  describe("idle service", () => {
    async function runOnce(
      recognizeImage: ReturnType<typeof create>["recognizeImage"],
      job: number,
    ) {
      const call = recognizeImage(image);
      await vi.advanceTimersByTimeAsync(0);
      jobs[job]?.resolve(empty);
      await call;
    }

    it("destroys the service after it has been idle, and loads a new one for the next call", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage } = create();
        await runOnce(recognizeImage, 0);
        await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
        expect(destroy).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(destroy).toHaveBeenCalledOnce();

        await runOnce(recognizeImage, 1);
        expect(load).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps the service while calls keep coming", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage } = create();
        await runOnce(recognizeImage, 0);
        await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
        await runOnce(recognizeImage, 1);
        await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
        expect(destroy).not.toHaveBeenCalled();
        expect(load).toHaveBeenCalledOnce();
      } finally {
        vi.useRealTimers();
      }
    });

    it("leaves no idle timer behind after close, so a script can exit", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage, close } = create();
        await runOnce(recognizeImage, 0);
        await close();
        expect(destroy).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    });

    it("does not destroy a service that a call is still using", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage } = create();
        const call = recognizeImage(image);
        await vi.advanceTimersByTimeAsync(IDLE_MS * 2);
        expect(destroy).not.toHaveBeenCalled();
        jobs[0]?.resolve(empty);
        await call;
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps the service while an aborted read is still running", async () => {
      vi.useFakeTimers();
      try {
        const { recognizeImage } = create();
        const controller = new AbortController();
        const call = recognizeImage(image, controller.signal);
        const settled = call.catch(() => {});
        await vi.advanceTimersByTimeAsync(0);
        controller.abort();
        await settled;
        await vi.advanceTimersByTimeAsync(IDLE_MS * 2);
        expect(destroy).not.toHaveBeenCalled();

        jobs[0]?.resolve(empty);
        await vi.advanceTimersByTimeAsync(IDLE_MS);
        expect(destroy).toHaveBeenCalledOnce();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it("close frees nothing when nothing was loaded", async () => {
    const { close } = create();

    await close();

    expect(destroy).not.toHaveBeenCalled();
  });

  it("close after a failed load does not throw", async () => {
    const { recognizeImage, close } = create();
    load.mockRejectedValueOnce(new Error("no such file"));
    await recognizeImage(image).catch(() => {});

    await expect(close()).resolves.toBeUndefined();
    expect(destroy).not.toHaveBeenCalled();
  });
});
