import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { coverPixels } from "./cover/cover";
import { findSecrets } from "./find-secrets";
import { closeOcr } from "./ocr/engine";

// An 800x120 PNG that reads "Contact: jane.doe@example.com".
const image = readFileSync(new URL("./fixtures/email.png", import.meta.url));
const assets = {
  langPath: fileURLToPath(new URL("../ocr/models", import.meta.url)),
};
const bounds = { width: 800, height: 120 };

afterAll(closeOcr);

describe("the engine in Node", () => {
  it("has no DOM to lean on", () => {
    expect(typeof document).toBe("undefined");
    expect(typeof window).toBe("undefined");
    expect(typeof OffscreenCanvas).toBe("undefined");
  });

  it("reads an image, finds the address and covers it", async () => {
    const found = await findSecrets(image, bounds, {
      assets,
      languages: ["eng"],
      enabled: ["email"],
    });

    expect(found.map((item) => item.category)).toEqual(["email"]);
    const box = found[0]?.box ?? { x: 0, y: 0, width: 0, height: 0 };
    // The box holds the address and leaves the label before it alone.
    expect(box.x).toBeGreaterThan(150);
    expect(box.width).toBeGreaterThan(300);

    const pixels = {
      ...bounds,
      data: new Uint8ClampedArray(bounds.width * bounds.height * 4).fill(255),
    };
    coverPixels(pixels, [
      { id: 1, region: box, cover: { type: "solid", color: "#000000" } },
    ]);
    const centre =
      ((box.y + Math.floor(box.height / 2)) * bounds.width +
        box.x +
        Math.floor(box.width / 2)) *
      4;
    expect([...pixels.data.slice(centre, centre + 4)]).toEqual([0, 0, 0, 255]);
  }, 30_000);
});
