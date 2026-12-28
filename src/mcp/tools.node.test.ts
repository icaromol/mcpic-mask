import { copyFile, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { storedAs, tiff, unreliablePngs, withExif } from "./png-fixtures.ts";
import { tools } from "./tools.ts";

const tool = tools[0];
let dir = "";
let input = "";
// Built from parts so no scanner takes it for a real key.
const FAKE_KEY = `AKIA${"Z2W4ANJDYWUF3QRB"}`;

async function screenshot(path: string, lines: string[]): Promise<void> {
  const canvas = createCanvas(900, 60 + lines.length * 60);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000000";
  context.font = "26px monospace";
  lines.forEach((line, index) => {
    context.fillText(line, 30, 60 + index * 60);
  });
  await writeFile(path, await canvas.encode("png"));
}

async function run(args: Record<string, unknown>) {
  const result = await tool?.run(args);
  const text = result?.content[0]?.text ?? "";
  return { isError: result?.isError === true, text };
}

async function pixel(path: string, x: number, y: number): Promise<number[]> {
  const image = await loadImage(await readFile(path));
  const context = createCanvas(image.width, image.height).getContext("2d");
  context.drawImage(image, 0, 0);
  return [...context.getImageData(x, y, 1, 1).data];
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "mask-tool-"));
  input = join(dir, "shot.png");
  await screenshot(input, ["API key:", FAKE_KEY]);
});

describe("redact", () => {
  it("is one tool named redact, described by the words agents search for", () => {
    expect(tools).toHaveLength(1);
    expect(tool?.name).toBe("redact");
    expect(tool?.description).toMatch(/hide secrets/i);
    expect(tool?.description).toMatch(/censor/i);
    expect(tool?.description).toMatch(/mask/i);
  });

  it("covers a fake key in a new file and never repeats it", async () => {
    const before = await readFile(input);
    const { isError, text } = await run({ path: input });

    expect(isError).toBe(false);
    expect(text).not.toContain(FAKE_KEY.slice(4));
    const summary = JSON.parse(text);
    expect(summary.output_path).toBe(join(dir, "shot-redacted.png"));
    expect(summary.covered).toBeGreaterThan(0);
    const [box] = summary.boxes;
    expect(box.category).toBe("api-key");
    // The key is on the second line and starts at x = 30: the box takes all of it.
    expect(box.x).toBeLessThanOrEqual(30);
    expect(box.width).toBeGreaterThan(280);
    expect(
      await pixel(
        summary.output_path,
        box.x + Math.floor(box.width / 2),
        box.y + Math.floor(box.height / 2),
      ),
    ).toEqual([0, 0, 0, 255]);
    expect(await readFile(input)).toEqual(before);
  }, 60_000);

  it("writes a label in the other formats", async () => {
    const output = join(dir, "label.jpg");
    const { isError, text } = await run({
      path: input,
      output_path: output,
      cover: "label",
      color: "#ff0000",
    });

    expect(isError).toBe(false);
    expect(JSON.parse(text).output_path).toBe(output);
    expect((await readFile(output)).subarray(0, 2)).toEqual(
      Buffer.from([0xff, 0xd8]),
    );
  }, 60_000);

  it("covers the right place in a JPEG stored sideways", async () => {
    // The screenshot turned 90 degrees, with an EXIF orientation that turns it back.
    const upright = await loadImage(await readFile(input));
    const canvas = createCanvas(upright.height, upright.width);
    const context = canvas.getContext("2d");
    context.translate(0, upright.width);
    context.rotate(-Math.PI / 2);
    context.drawImage(upright, 0, 0);
    const jpeg = await canvas.encode("jpeg", 95);
    // APP1 with one entry: orientation 6.
    const exif = Buffer.from(
      "ffe100224578696600004d4d002a000000080001011200030000000100060000" +
        "00000000",
      "hex",
    );
    const sideways = join(dir, "sideways.jpg");
    await writeFile(
      sideways,
      Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]),
    );

    const { text } = await run({ path: sideways });

    const summary = JSON.parse(text);
    expect(summary.covered).toBeGreaterThan(0);
    const [box] = summary.boxes;
    expect(box.x).toBeLessThanOrEqual(30);
    expect(box.width).toBeGreaterThan(280);
    const covered = await loadImage(await readFile(summary.output_path));
    expect([covered.width, covered.height]).toEqual([
      upright.width,
      upright.height,
    ]);
  }, 60_000);

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    "covers the key in a PNG with orientation %i",
    async (orientation) => {
      const upright = await readFile(input);
      const tagged = join(dir, `tagged-${orientation}.png`);
      await writeFile(
        tagged,
        withExif(await storedAs(upright, orientation), tiff(orientation)),
      );
      const plain = JSON.parse(
        (
          await run({
            path: input,
            output_path: join(dir, "plain.png"),
            overwrite: true,
          })
        ).text,
      );

      const summary = JSON.parse((await run({ path: tagged })).text);

      expect(summary.covered).toBeGreaterThan(0);
      expect(summary.boxes).toEqual(plain.boxes);
      const shown = async (path: string) => {
        const image = await loadImage(await readFile(path));
        const context = createCanvas(image.width, image.height).getContext(
          "2d",
        );
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height);
      };
      expect(await shown(summary.output_path)).toEqual(
        await shown(plain.output_path),
      );
    },
    60_000,
  );

  it("writes nothing for a PNG whose orientation is not certain", async () => {
    const output = join(dir, "unsure-out.png");
    for (const [name, bytes] of unreliablePngs(await readFile(input))) {
      const source = join(dir, "unsure.png");
      await writeFile(source, bytes);
      const { isError, text } = await run({
        path: source,
        output_path: output,
      });
      expect(isError, name).toBe(true);
      expect(text, name).toContain("Could not process");
    }
    await expect(readFile(output)).rejects.toThrow();
  }, 60_000);

  it("does not overwrite unless asked", async () => {
    const output = join(dir, "taken.png");
    await copyFile(input, output);
    const before = await readFile(output);

    const refused = await run({ path: input, output_path: output });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("already exists");
    expect(await readFile(output)).toEqual(before);

    const replaced = await run({
      path: input,
      output_path: output,
      overwrite: true,
    });
    expect(replaced.isError).toBe(false);
    expect(await readFile(output)).not.toEqual(before);
  }, 60_000);

  it("writes nothing when nothing is found", async () => {
    const clean = join(dir, "clean.png");
    await screenshot(clean, ["The meeting is at noon"]);

    const { isError, text } = await run({ path: clean });

    expect(isError).toBe(false);
    expect(JSON.parse(text)).toMatchObject({ covered: 0, output_path: null });
    await expect(readFile(join(dir, "clean-redacted.png"))).rejects.toThrow();
  }, 60_000);

  it.each([
    [{ path: "shot.png" }, "must be absolute"],
    [{ path: "/x/shot.txt" }, "Unsupported file type"],
    [{ path: "/x/shot.png", output_path: "out.png" }, "absolute path"],
    [{ path: "/x/shot.png", categories: ["all"] }, "Unknown category"],
    [{ path: "/x/shot.png", patterns: ["("] }, "cannot be used (invalid)"],
    [{ path: "/x/shot.png", cover: "none" }, "must be one of"],
    [{ path: "/x/shot.png" }, "Could not find"],
  ])("refuses %o", async (args, message) => {
    const { isError, text } = await run(args);
    expect(isError).toBe(true);
    expect(text).toContain(message);
  });

  it("works with the network unavailable", async () => {
    // Every call closes the OCR service, so this one loads the models from disk again.
    const fetch = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    vi.stubGlobal("fetch", fetch);
    try {
      const output = join(dir, "offline.png");
      const { isError, text } = await run({ path: input, output_path: output });

      expect(isError).toBe(false);
      expect(JSON.parse(text).covered).toBeGreaterThan(0);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  }, 60_000);
});
