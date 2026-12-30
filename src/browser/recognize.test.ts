import { afterEach, describe, expect, it, vi } from "vitest";
import { recognize } from "./recognize";

interface Message {
  type: string;
  id?: number;
  assets?: { base: string };
}

class FakeWorker {
  static all: FakeWorker[] = [];
  sent: Message[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror:
    | ((event: { message: string; preventDefault(): void }) => void)
    | null = null;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(message: Message) {
    this.sent.push(message);
  }
  terminate() {}
  base = () => this.sent[0]?.assets?.base;
  calls = () => this.sent.filter((message) => message.type === "recognize");
  answer() {
    for (const { id } of this.calls()) {
      this.onmessage?.({ data: { type: "result", id, result: id } });
    }
  }
}

function fakeBrowser() {
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("ImageData", class {});
  vi.stubGlobal("document", { baseURI: "https://host.test/app/page.html" });
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ drawImage() {} });
      convertToBlob = async () => new Blob(["png"]);
    },
  );
}

const source = { width: 1, height: 1 } as ImageBitmap;

describe("recognize", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects before starting the worker when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      recognize(source, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("keeps one worker per OCR location, resolved against the page", async () => {
    fakeBrowser();
    const calls = [
      recognize(source, { base: "./ocr" }),
      recognize(source, { base: "/other/" }),
      recognize(source, { base: "./ocr" }),
    ];
    await vi.waitFor(() =>
      expect(FakeWorker.all.flatMap((worker) => worker.calls())).toHaveLength(
        3,
      ),
    );

    expect(FakeWorker.all.map((worker) => worker.base())).toEqual([
      "https://host.test/app/ocr",
      "https://host.test/other/",
    ]);

    // A worker that fails takes only its own calls with it.
    const [first, second] = FakeWorker.all;
    first?.onerror?.({ message: "broken", preventDefault() {} });
    second?.answer();
    await expect(calls[0]).rejects.toThrow("broken");
    await expect(calls[2]).rejects.toThrow("broken");
    await expect(calls[1]).resolves.toBeDefined();
  });
});
