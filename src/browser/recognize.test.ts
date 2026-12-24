import { describe, expect, it } from "vitest";
import { recognize } from "./recognize";

describe("recognize", () => {
  it("rejects before loading anything when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      recognize({ width: 1, height: 1 } as ImageBitmap, {
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("rejects an empty language list", async () => {
    await expect(
      recognize({ width: 1, height: 1 } as ImageBitmap, { languages: [] }),
    ).rejects.toBeInstanceOf(RangeError);
  });
});
